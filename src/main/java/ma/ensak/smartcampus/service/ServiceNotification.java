package ma.ensak.smartcampus.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import ma.ensak.smartcampus.dto.NotificationDtos.NotificationResponse;
import ma.ensak.smartcampus.entity.*;
import ma.ensak.smartcampus.enums.Role;
import ma.ensak.smartcampus.enums.TypeNotification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Notifications affichées dans l'application (cloche + compteur). Pas d'envoi d'e-mail.
 *
 *  - Étudiant / enseignant : confirmation, rappel, annulation de SES réservations.
 *  - Administrateur : uniquement les nouvelles demandes d'amphithéâtre à valider.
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

    public ServiceNotification(NotificationRepository repo, UserRepository users) {
        this.repo = repo;
        this.users = users;
    }

    // ---------- Création (appelée par ServiceReservation, dans sa transaction) ----------

    /** Confirmation envoyée au titulaire de la réservation (jamais à un administrateur). */
    @Transactional
    public void confirmation(Reservation r) {
        if (r.getUtilisateur().getRole() == Role.ADMIN) return;
        repo.save(new Notification(TypeNotification.CONFIRMATION, "Réservation confirmée",
                "Votre réservation de " + creneau(r) + " est confirmée.",
                r.getUtilisateur(), r));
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
        repo.save(new Notification(TypeNotification.ANNULATION, "Réservation annulée",
                message, r.getUtilisateur(), r));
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
            repo.save(new Notification(TypeNotification.DEMANDE_AMPHI,
                    "Nouvelle demande d'amphithéâtre", message, admin, r));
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

    // ---------- Utilitaires ----------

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
}