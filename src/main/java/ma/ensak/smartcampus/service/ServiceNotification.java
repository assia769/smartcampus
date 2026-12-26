package ma.ensak.smartcampus.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import ma.ensak.smartcampus.dto.NotificationDtos.EchecResponse;
import ma.ensak.smartcampus.dto.NotificationDtos.NotificationResponse;
import ma.ensak.smartcampus.entity.*;
import ma.ensak.smartcampus.enums.Role;
import ma.ensak.smartcampus.enums.StatutEnvoi;
import ma.ensak.smartcampus.enums.TypeNotification;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Notifications affichées dans l'application (cloche + compteur), avec copie e-mail optionnelle.
 *
 *  - Étudiant / enseignant : confirmation, rappel, annulation de SES réservations.
 *  - Administrateur : uniquement les nouvelles demandes d'amphithéâtre à valider.
 *
 * Anti-doublons : une notification est unique par (destinataire, réservation, type),
 * contrôlée ici ET par une contrainte d'unicité en base.
 */
@Service
public class ServiceNotification {

    private static final DateTimeFormatter JOUR = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter HEURE = DateTimeFormatter.ofPattern("HH:mm");

    private static final List<TypeNotification> TYPES_ADMIN = List.of(TypeNotification.DEMANDE_AMPHI);
    private static final List<TypeNotification> TYPES_UTILISATEUR = List.of(
            TypeNotification.CONFIRMATION, TypeNotification.RAPPEL, TypeNotification.ANNULATION);

    private final NotificationRepository repo;
    private final UserRepository users;

    @PersistenceContext
    private EntityManager em;

    /** Canal e-mail : désactivé par défaut (app.notifications.email.enabled). */
    @Value("${app.notifications.email.enabled:false}")
    private boolean emailActif;

    @Value("${app.notifications.email.max-tentatives:3}")
    private int maxTentatives;

    public ServiceNotification(NotificationRepository repo, UserRepository users) {
        this.repo = repo;
        this.users = users;
    }

    // ---------- Création (appelée par ServiceReservation, dans sa transaction) ----------

    /** Confirmation envoyée au titulaire de la réservation (jamais à un administrateur). */
    @Transactional
    public void confirmation(Reservation r) {
        if (r.getUtilisateur().getRole() == Role.ADMIN) return;
        sauvegarder(TypeNotification.CONFIRMATION, "Réservation confirmée",
                "Votre réservation de " + creneau(r) + " est confirmée.",
                r.getUtilisateur(), r);
    }

    /** Annulation envoyée au titulaire de la réservation (jamais à un administrateur). */
    @Transactional
    public void annulation(Reservation r, User acteur, String motif) {
        if (r.getUtilisateur().getRole() == Role.ADMIN) return;
        boolean parAdmin = !acteur.getId().equals(r.getUtilisateur().getId());
        String message = parAdmin
                ? "Votre réservation de " + creneau(r) + " a été annulée par l'administration."
                  + (motif != null && !motif.isBlank() ? " Motif : " + motif : "")
                : "Vous avez annulé votre réservation de " + creneau(r) + ".";
        sauvegarder(TypeNotification.ANNULATION, "Réservation annulée", message, r.getUtilisateur(), r);
    }

    /** Rappel avant le début de la réservation. Retourne false si le rappel existe déjà (ou si le titulaire est admin). */
    @Transactional
    public boolean rappel(Reservation r, long minutesRestantes) {
        if (r.getUtilisateur().getRole() == Role.ADMIN) return false;
        return sauvegarder(TypeNotification.RAPPEL, "Rappel de réservation",
                "Rappel : votre réservation de " + creneau(r) + " commence dans " + duree(minutesRestantes) + ".",
                r.getUtilisateur(), r);
    }

    /** Nouvelle demande d'amphithéâtre : prévient tous les administrateurs actifs. */
    @Transactional
    public void demandeAmphi(Reservation r) {
        List<User> admins = em.createQuery(
                        "select u from User u where u.role = :role and u.actif = true", User.class)
                .setParameter("role", Role.ADMIN)
                .getResultList();
        String message = r.getUtilisateur().getNom() + " demande " + creneau(r)
                + (r.getMotif() != null && !r.getMotif().isBlank() ? ". Motif : " + r.getMotif() : ".");
        for (User admin : admins) {
            sauvegarder(TypeNotification.DEMANDE_AMPHI, "Nouvelle demande d'amphithéâtre", message, admin, r);
        }
    }

    // ---------- Consultation par l'utilisateur connecté ----------

    @Transactional(readOnly = true)
    public List<NotificationResponse> lister(String email) {
        User u = utilisateur(email);
        return repo.findTop50ByDestinataireIdAndTypeInOrderByDateCreationDesc(u.getId(), typesVisibles(u)).stream()
                .map(NotificationResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public long nonLues(String email) {
        User u = utilisateur(email);
        return repo.countByDestinataireIdAndLueFalseAndTypeIn(u.getId(), typesVisibles(u));
    }

    @Transactional
    public void marquerLue(String email, Long id) {
        Notification n = repo.findByIdAndDestinataireId(id, utilisateur(email).getId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification introuvable"));
        n.setLue(true);
    }

    @Transactional
    public void toutMarquerLu(String email) {
        repo.marquerToutesLues(utilisateur(email).getId());
    }

    // ---------- S7-C3 : suivi des échecs (administrateur) ----------

    @Transactional(readOnly = true)
    public List<EchecResponse> echecs() {
        return repo.findByStatutEnvoiOrderByDateDernierEssaiDesc(StatutEnvoi.ECHEC).stream()
                .map(n -> EchecResponse.from(n, maxTentatives)).toList();
    }

    /** Relance un envoi en échec : la tâche planifiée le reprend au prochain passage. */
    @Transactional
    public void renvoyer(Long id) {
        Notification n = repo.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification introuvable"));
        if (n.getStatutEnvoi() != StatutEnvoi.ECHEC) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cet envoi n'est pas en échec");
        }
        n.reprogrammer();
    }

    // ---------- Utilitaires ----------

    /** Crée la notification sauf si elle existe déjà. Retourne true si elle a été créée. */
    private boolean sauvegarder(TypeNotification type, String sujet, String message, User destinataire, Reservation r) {
        if (repo.existsByDestinataireIdAndReservationIdAndType(destinataire.getId(), r.getId(), type)) {
            return false; // doublon évité
        }
        repo.save(new Notification(type, sujet, message, destinataire, r, emailActif));
        return true;
    }

    /** L'admin ne voit que les demandes d'amphi (les anciennes confirmations sont masquées). */
    private static List<TypeNotification> typesVisibles(User u) {
        return u.getRole() == Role.ADMIN ? TYPES_ADMIN : TYPES_UTILISATEUR;
    }

    private User utilisateur(String email) {
        return users.findByEmail(email).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur introuvable"));
    }

    private String creneau(Reservation r) {
        return r.getSalle().getNom() + " le " + JOUR.format(r.getDateDebut())
                + " de " + HEURE.format(r.getDateDebut()) + " à " + HEURE.format(r.getDateFin());
    }

    private static String duree(long minutes) {
        long h = minutes / 60;
        long m = minutes % 60;
        if (h == 0) return Math.max(1, m) + " min";
        return m == 0 ? h + " h" : h + " h " + m + " min";
    }
}