package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.dto.ReservationDtos.*;
import ma.ensak.smartcampus.dto.SalleDtos.SalleResponse;
import ma.ensak.smartcampus.entity.*;
import ma.ensak.smartcampus.enums.EtatSalle;
import ma.ensak.smartcampus.enums.Role;
import ma.ensak.smartcampus.enums.StatutReservation;
import ma.ensak.smartcampus.enums.TypeSalle;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Collectors;

@Service
public class ServiceReservation {

    private static final LocalTime OUVERTURE = LocalTime.of(8, 0);
    private static final LocalTime FERMETURE = LocalTime.of(20, 0);
    private static final int DUREE_MIN = 30;
    private static final int MAX_ALTERNATIVES = 6;
    private static final int MAX_HISTORIQUE = 30;
    private static final String ETAT_DEFECTUEUX = "DEFECTUEUX";

    private final ReservationRepository reservations;
    private final SalleRepository salles;
    private final UserRepository users;
    private final MaterielRepository materiels;
    private final ServiceNotification notifications;
    private final int dureeMaxMinutes;

    public ServiceReservation(ReservationRepository reservations, SalleRepository salles,
                              UserRepository users, MaterielRepository materiels,
                              ServiceNotification notifications,
                              @Value("${app.reservation.duree-max-minutes:240}") int dureeMaxMinutes) {
        this.reservations = reservations;
        this.salles = salles;
        this.users = users;
        this.materiels = materiels;
        this.notifications = notifications;
        this.dureeMaxMinutes = dureeMaxMinutes;
    }

    // ---------- Réserver ----------

    /**
     * Politique de stock :
     *  - salle normale (confirmée directement) : le matériel est décrémenté à la création ;
     *  - amphi (EN_ATTENTE) : le matériel est seulement vérifié, puis décrémenté à la validation admin.
     */
    @Transactional
    public ReservationResponse creer(String email, ReservationRequest req) {
        User u = utilisateur(email);
        LocalDateTime debut = req.dateDebut();
        LocalDateTime fin = debut.plusMinutes(req.dureeMinutes());
        validerCreneau(debut, req.dureeMinutes());

        // Verrou sur la salle : sérialise les réservations simultanées de la même salle
        Salle s = salles.findByIdForUpdate(req.salleId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Salle introuvable"));
        if (s.getEtat() == EtatSalle.HORS_SERVICE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Salle hors service");
        }

        boolean amphi = s.getType() == TypeSalle.AMPHITHEATRE;
        if (amphi && u.getRole() != Role.ADMIN && (req.motif() == null || req.motif().isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Le motif est obligatoire pour un amphithéâtre");
        }

        if (reservations.compterChevauchements(s.getId(), StatutReservation.CONFIRMEE, debut, fin) > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Créneau déjà réservé");
        }

        Reservation r = new Reservation();
        r.setUtilisateur(u);
        r.setSalle(s);
        r.setDateDebut(debut);
        r.setDateFin(fin);
        r.setMotif(req.motif() == null || req.motif().isBlank() ? null : req.motif().trim());
        // Amphi demandé par un non-admin : en attente de validation. Sinon : confirmée directement.
        boolean validationRequise = amphi && u.getRole() != Role.ADMIN;
        r.setStatut(validationRequise ? StatutReservation.EN_ATTENTE : StatutReservation.CONFIRMEE);

        // Matériel (optionnel) : lignes + contrôle du stock
        ajouterLignes(r, fusionner(req.materiels()));
        if (!validationRequise) {
            prendreStock(r);
        }

        Reservation saved = reservations.save(r);
        if (validationRequise) {
            notifications.demandeAmphi(saved);   // prévient les administrateurs
        } else {
            notifications.confirmation(saved);   // ignorée si le titulaire est admin
        }
        return ReservationResponse.from(saved, false);
    }

    // ---------- Consultation ----------

    @Transactional(readOnly = true)
    public List<ReservationResponse> mes(String email) {
        User u = utilisateur(email);
        return reservations.findByUtilisateurIdOrderByDateDebutDesc(u.getId()).stream()
                .map(r -> ReservationResponse.from(r, false)).toList();
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> enAttente() {
        return reservations.findByStatutOrderByDateDebutAsc(StatutReservation.EN_ATTENTE).stream()
                .map(r -> ReservationResponse.from(r, reservations.compterChevauchements(
                        r.getSalle().getId(), StatutReservation.CONFIRMEE, r.getDateDebut(), r.getDateFin()) > 0))
                .toList();
    }

    /** Vue admin : recherche de toutes les réservations (par demandeur, e-mail ou salle) et par statut. */
    @Transactional(readOnly = true)
    public List<ReservationResponse> toutes(String q, StatutReservation statut) {
        String needle = q == null ? "" : q.trim().toLowerCase();
        return reservations.findAllByOrderByDateDebutDesc().stream()
                .filter(r -> statut == null || r.getStatut() == statut)
                .filter(r -> needle.isEmpty()
                        || r.getUtilisateur().getNom().toLowerCase().contains(needle)
                        || r.getUtilisateur().getEmail().toLowerCase().contains(needle)
                        || r.getSalle().getNom().toLowerCase().contains(needle))
                .map(r -> ReservationResponse.from(r, false)).toList();
    }

    /** Matériel proposé à la réservation : encore en stock et non défectueux. */
    @Transactional(readOnly = true)
    public List<MaterielDisponible> materielDisponible() {
        return materiels.findByQuantiteDisponibleGreaterThanOrderByDesignationAsc(0).stream()
                .filter(m -> !ETAT_DEFECTUEUX.equalsIgnoreCase(m.getEtat()))
                .map(m -> new MaterielDisponible(m.getId(), m.getDesignation(),
                        m.getQuantiteDisponible(), m.getEtat()))
                .toList();
    }

    /** Salles libres sur un créneau (état DISPONIBLE et aucune réservation confirmée qui chevauche). */
    @Transactional(readOnly = true)
    public List<SalleResponse> disponibles(LocalDateTime debut, int dureeMinutes, TypeSalle type, Integer capaciteMin) {
        validerCreneau(debut, dureeMinutes);
        return libres(debut, dureeMinutes, type, capaciteMin).stream().map(SalleResponse::from).toList();
    }

    /** Salles équivalentes (même type, capacité suffisante, équipements proches) si la salle choisie est prise. */
    @Transactional(readOnly = true)
    public List<SalleResponse> suggestions(Long salleId, LocalDateTime debut, int dureeMinutes) {
        validerCreneau(debut, dureeMinutes);
        Salle cible = salles.findById(salleId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Salle introuvable"));
        Set<String> noms = cible.getEquipements().stream()
                .map(e -> e.getNom().toLowerCase()).collect(Collectors.toSet());
        return libres(debut, dureeMinutes, cible.getType(), cible.getCapacite()).stream()
                .filter(s -> !s.getId().equals(salleId))
                .sorted(Comparator
                        .comparingLong((Salle x) -> -x.getEquipements().stream()
                                .filter(e -> noms.contains(e.getNom().toLowerCase())).count())
                        .thenComparing(Salle::getCapacite))
                .limit(5)
                .map(SalleResponse::from).toList();
    }

    /** Créneaux occupés d'une salle sur la semaine commençant à la date donnée. */
    @Transactional(readOnly = true)
    public List<CreneauResponse> calendrier(Long salleId, LocalDate debutSemaine) {
        LocalDateTime debut = debutSemaine.atStartOfDay();
        return reservations.creneaux(salleId, StatutReservation.CONFIRMEE, debut, debut.plusDays(7)).stream()
                .map(r -> new CreneauResponse(r.getDateDebut(), r.getDateFin())).toList();
    }

    // ---------- S5-B2 : alternatives au même créneau ----------

    /**
     * Propose des salles libres sur TOUT le créneau [debut, debut + durée[.
     * - exclut les salles hors service et la salle demandée ;
     * - capacité >= capaciteMin (par défaut : celle de la salle demandée) ;
     * - tous les équipements demandés doivent être présents ET non défectueux ;
     * - type : celui demandé, sinon celui de la salle demandée.
     * Tri : même bâtiment d'abord, puis la capacité la plus proche du besoin.
     */
    @Transactional(readOnly = true)
    public AlternativesResponse alternatives(Long salleId, LocalDateTime debut, int dureeMinutes,
                                             Integer capaciteMin, TypeSalle type, List<String> equipements) {
        validerCreneau(debut, dureeMinutes);
        LocalDateTime fin = debut.plusMinutes(dureeMinutes);

        Salle cible = null;
        if (salleId != null) {
            cible = salles.findById(salleId).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.NOT_FOUND, "Salle introuvable"));
        }
        boolean occupee = cible != null
                && reservations.compterChevauchements(cible.getId(), StatutReservation.CONFIRMEE, debut, fin) > 0;

        int capacite = capaciteMin != null ? capaciteMin : (cible != null ? cible.getCapacite() : 1);
        TypeSalle typeVoulu = type != null ? type : (cible != null ? cible.getType() : null);
        Set<String> requis = normaliser(equipements);
        final Salle ref = cible;

        List<AlternativeResponse> liste = libres(debut, dureeMinutes, typeVoulu, capacite).stream()
                .filter(s -> ref == null || !s.getId().equals(ref.getId()))
                .filter(s -> equipementsFonctionnels(s).containsAll(requis))
                .map(s -> new AlternativeResponse(SalleResponse.from(s),
                        ref != null && s.getBatiment().equalsIgnoreCase(ref.getBatiment()),
                        s.getCapacite() - capacite))
                .sorted(Comparator.comparing(AlternativeResponse::memeBatiment).reversed()
                        .thenComparingInt(AlternativeResponse::placesEnPlus)
                        .thenComparing(a -> a.salle().nom()))
                .limit(MAX_ALTERNATIVES)
                .toList();
        return new AlternativesResponse(occupee, capacite, liste);
    }

    // ---------- S5-B2 : calendrier de la semaine (toutes les salles) ----------

    /** Réservations confirmées de toutes les salles sur la semaine (lundi à dimanche) contenant la date. */
    @Transactional(readOnly = true)
    public List<CreneauSalleResponse> calendrierSemaine(String email, LocalDate date) {
        User courant = utilisateur(email);
        LocalDateTime debut = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).atStartOfDay();
        return reservations.creneauxPeriode(StatutReservation.CONFIRMEE, debut, debut.plusDays(7)).stream()
                .map(r -> new CreneauSalleResponse(
                        r.getSalle().getId(), r.getSalle().getNom(), r.getSalle().getBatiment(),
                        r.getDateDebut(), r.getDateFin(),
                        estMienne(courant, r),
                        voitDetails(courant, r) ? r.getUtilisateur().getNom() : null))
                .toList();
    }

    // ---------- S5-B2 : historique et prochaines réservations d'une salle ----------

    @Transactional(readOnly = true)
    public HistoriqueSalleResponse historique(String email, Long salleId) {
        User courant = utilisateur(email);
        Salle s = salles.findById(salleId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Salle introuvable"));
        LocalDateTime maintenant = LocalDateTime.now();
        List<StatutReservation> statuts = List.of(StatutReservation.CONFIRMEE, StatutReservation.EN_ATTENTE);
        List<ReservationSalleItem> aVenir = reservations.aVenirSalle(salleId, statuts, maintenant).stream()
                .map(r -> item(courant, r)).toList();
        List<ReservationSalleItem> passees = reservations
                .passeesSalle(salleId, statuts, maintenant, PageRequest.of(0, MAX_HISTORIQUE)).stream()
                .map(r -> item(courant, r)).toList();
        return new HistoriqueSalleResponse(s.getId(), s.getNom(), s.getBatiment(), s.getEtat(), aVenir, passees);
    }

    // ---------- Agenda hebdomadaire d'une salle ----------

    /**
     * Agenda d'une salle sur la semaine (lundi à dimanche) contenant la date.
     * Les demandes EN_ATTENTE sont incluses pour information mais ne bloquent pas le créneau.
     */
    @Transactional(readOnly = true)
    public AgendaSalleResponse agendaSalle(String email, Long salleId, LocalDate date) {
        User courant = utilisateur(email);
        Salle s = salles.findById(salleId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Salle introuvable"));
        LocalDateTime debut = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).atStartOfDay();
        List<ReservationSalleItem> items = reservations
                .agendaSalle(salleId, List.of(StatutReservation.CONFIRMEE, StatutReservation.EN_ATTENTE),
                        debut, debut.plusDays(7))
                .stream().map(r -> item(courant, r)).toList();
        return new AgendaSalleResponse(s.getId(), s.getNom(), s.getBatiment(), s.getEtat(), items);
    }

    // ---------- Annuler ----------

    /** Annulation par le propriétaire (ou par un admin sans motif via DELETE). */
    @Transactional
    public ReservationResponse annuler(String email, Long id) {
        User u = utilisateur(email);
        Reservation r = trouverVerrouille(id);
        boolean proprietaire = r.getUtilisateur().getId().equals(u.getId());
        if (!proprietaire && u.getRole() != Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé");
        }
        return annulerInterne(u, r, null);
    }

    /** S5-A2 : annulation administrative avec motif obligatoire. */
    @Transactional
    public ReservationResponse annulerParAdmin(String emailAdmin, Long id, String motif) {
        User admin = utilisateur(emailAdmin);
        if (admin.getRole() != Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé");
        }
        Reservation r = trouverVerrouille(id);
        return annulerInterne(admin, r, motif.trim());
    }

    private ReservationResponse annulerInterne(User acteur, Reservation r, String motif) {
        StatutReservation ancien = r.getStatut();
        if (ancien != StatutReservation.CONFIRMEE && ancien != StatutReservation.EN_ATTENTE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette réservation ne peut plus être annulée");
        }
        LocalDateTime maintenant = LocalDateTime.now();
        boolean proprietaire = r.getUtilisateur().getId().equals(acteur.getId());
        boolean adminSurAutrui = acteur.getRole() == Role.ADMIN && !proprietaire;
        if (adminSurAutrui) {
            // L'admin peut intervenir tant que la réservation n'est pas terminée.
            if (!r.getDateFin().isAfter(maintenant)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Annulation impossible : la réservation est déjà terminée");
            }
        } else if (!r.getDateDebut().isAfter(maintenant)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Annulation impossible : la réservation a déjà commencé");
        }

        // Le stock n'a été décrémenté que pour une réservation CONFIRMEE : on ne restitue que dans ce cas.
        if (ancien == StatutReservation.CONFIRMEE) {
            rendreStock(r);
        }
        r.setStatut(StatutReservation.ANNULEE);
        r.setDateAnnulation(maintenant);
        r.setAnnulePar(acteur);
        r.setMotifAnnulation(motif == null || motif.isBlank() ? null : motif);
        Reservation saved = reservations.save(r);
        notifications.annulation(saved, acteur, motif);
        return ReservationResponse.from(saved, false);
    }

    // ---------- Validation des amphis (admin) ----------

    @Transactional
    public ReservationResponse valider(String emailAdmin, Long id) {
        User admin = utilisateur(emailAdmin);
        Reservation r = trouverVerrouille(id);
        salles.findByIdForUpdate(r.getSalle().getId()); // même verrou que la création
        if (r.getStatut() != StatutReservation.EN_ATTENTE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette demande a déjà été traitée");
        }
        if (r.getSalle().getEtat() == EtatSalle.HORS_SERVICE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Salle hors service");
        }
        if (!r.getDateDebut().isAfter(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "La date de cette demande est déjà passée");
        }
        if (reservations.compterChevauchements(r.getSalle().getId(), StatutReservation.CONFIRMEE,
                r.getDateDebut(), r.getDateFin()) > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Conflit : une réservation confirmée existe déjà sur ce créneau");
        }
        // Décrémentation du matériel à la validation (échoue en 409 si le stock a baissé entre-temps)
        prendreStock(r);
        r.setStatut(StatutReservation.CONFIRMEE);
        r.setDecideur(admin);
        r.setDateDecision(LocalDateTime.now());
        Reservation saved = reservations.save(r);
        notifications.confirmation(saved);
        return ReservationResponse.from(saved, false);
    }

    @Transactional
    public ReservationResponse refuser(String emailAdmin, Long id, String motif) {
        User admin = utilisateur(emailAdmin);
        Reservation r = trouverVerrouille(id);
        if (r.getStatut() != StatutReservation.EN_ATTENTE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette demande a déjà été traitée");
        }
        // Aucun stock n'avait été décrémenté pour une demande EN_ATTENTE : rien à restituer.
        r.setStatut(StatutReservation.REFUSEE);
        r.setMotifRefus(motif.trim());
        r.setDecideur(admin);
        r.setDateDecision(LocalDateTime.now());
        return ReservationResponse.from(reservations.save(r), false);
    }

    // ---------- Matériel : lignes et stock ----------

    /** Fusionne les doublons d'un même article et trie par id (ordre de verrouillage stable = pas d'interblocage). */
    private Map<Long, Integer> fusionner(List<LigneMaterielRequest> demandes) {
        Map<Long, Integer> m = new TreeMap<>();
        if (demandes != null) {
            for (LigneMaterielRequest d : demandes) {
                m.merge(d.materielId(), d.quantite(), Integer::sum);
            }
        }
        return m;
    }

    /** Crée les lignes de matériel de la réservation après avoir contrôlé existence, état et quantité. */
    private void ajouterLignes(Reservation r, Map<Long, Integer> demandes) {
        for (Map.Entry<Long, Integer> e : demandes.entrySet()) {
            Materiel m = materiels.findByIdForUpdate(e.getKey()).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.NOT_FOUND, "Matériel introuvable"));
            if (ETAT_DEFECTUEUX.equalsIgnoreCase(m.getEtat())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "« " + m.getDesignation() + " » est défectueux et ne peut pas être réservé");
            }
            if (e.getValue() > m.getQuantiteDisponible()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, stockInsuffisant(m));
            }
            r.ajouterLigneMateriel(new LigneMaterielReservation(m, e.getValue()));
        }
    }

    /** Décrémente le stock disponible pour toutes les lignes de la réservation. */
    private void prendreStock(Reservation r) {
        for (LigneMaterielReservation l : lignesTriees(r)) {
            Materiel m = materiels.findByIdForUpdate(l.getMateriel().getId()).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.NOT_FOUND, "Matériel introuvable"));
            if (l.getQuantite() > m.getQuantiteDisponible()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, stockInsuffisant(m));
            }
            m.setQuantiteDisponible(m.getQuantiteDisponible() - l.getQuantite());
        }
    }

    /** Restitue le stock (jamais au-delà de la quantité totale). */
    private void rendreStock(Reservation r) {
        for (LigneMaterielReservation l : lignesTriees(r)) {
            Materiel m = materiels.findByIdForUpdate(l.getMateriel().getId()).orElse(null);
            if (m == null) continue;
            m.setQuantiteDisponible(Math.min(m.getQuantiteTotale(),
                    m.getQuantiteDisponible() + l.getQuantite()));
        }
    }

    private List<LigneMaterielReservation> lignesTriees(Reservation r) {
        return r.getLignesMateriel().stream()
                .sorted(Comparator.comparing(l -> l.getMateriel().getId())).toList();
    }

    private String stockInsuffisant(Materiel m) {
        return "Stock insuffisant pour « " + m.getDesignation() + " » (disponible : "
                + m.getQuantiteDisponible() + ")";
    }

    // ---------- Utilitaires ----------

    private List<Salle> libres(LocalDateTime debut, int dureeMinutes, TypeSalle type, Integer capaciteMin) {
        Set<Long> occupees = new HashSet<>(reservations.sallesOccupees(
                StatutReservation.CONFIRMEE, debut, debut.plusMinutes(dureeMinutes)));
        return salles.findAllByOrderByBatimentAscNomAsc().stream()
                .filter(s -> s.getEtat() == EtatSalle.DISPONIBLE)
                .filter(s -> !occupees.contains(s.getId()))
                .filter(s -> type == null || s.getType() == type)
                .filter(s -> capaciteMin == null || s.getCapacite() >= capaciteMin)
                .toList();
    }

    /** Noms (en minuscules) des équipements de la salle qui ne sont pas défectueux. */
    private static Set<String> equipementsFonctionnels(Salle s) {
        return s.getEquipements().stream()
                .filter(e -> !"DEFECTUEUX".equalsIgnoreCase(e.getEtat()))
                .map(e -> e.getNom().trim().toLowerCase())
                .collect(Collectors.toSet());
    }

    private static Set<String> normaliser(List<String> noms) {
        if (noms == null) return Collections.emptySet();
        return noms.stream()
                .filter(n -> n != null && !n.isBlank())
                .map(n -> n.trim().toLowerCase())
                .collect(Collectors.toSet());
    }

    private static boolean estMienne(User courant, Reservation r) {
        return r.getUtilisateur().getId().equals(courant.getId());
    }

    /** Seuls l'administrateur et le titulaire voient le nom du demandeur et le motif. */
    private static boolean voitDetails(User courant, Reservation r) {
        return courant.getRole() == Role.ADMIN || estMienne(courant, r);
    }

    private static ReservationSalleItem item(User courant, Reservation r) {
        boolean details = voitDetails(courant, r);
        return new ReservationSalleItem(r.getId(), r.getDateDebut(), r.getDateFin(), r.getStatut(),
                details ? r.getMotif() : null,
                details ? r.getUtilisateur().getNom() : null,
                estMienne(courant, r));
    }

    private void validerCreneau(LocalDateTime debut, int dureeMinutes) {
        if (debut == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Date de début obligatoire");
        if (dureeMinutes < DUREE_MIN || dureeMinutes > dureeMaxMinutes) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "La durée doit être comprise entre " + DUREE_MIN + " et " + dureeMaxMinutes + " minutes");
        }
        if (!debut.isAfter(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le créneau doit être dans le futur");
        }
        LocalDateTime fin = debut.plusMinutes(dureeMinutes);
        if (!fin.toLocalDate().equals(debut.toLocalDate())
                || debut.toLocalTime().isBefore(OUVERTURE) || fin.toLocalTime().isAfter(FERMETURE)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Les réservations sont possibles de 08:00 à 20:00 le même jour");
        }
    }

    private User utilisateur(String email) {
        return users.findByEmail(email).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur introuvable"));
    }

    private Reservation trouverVerrouille(Long id) {
        return reservations.findByIdForUpdate(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Réservation introuvable"));
    }
}