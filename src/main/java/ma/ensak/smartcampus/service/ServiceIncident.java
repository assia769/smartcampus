package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.dto.IncidentDtos.*;
import ma.ensak.smartcampus.entity.*;
import ma.ensak.smartcampus.enums.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class ServiceIncident {

    private final IncidentRepository incidents;
    private final HistoriqueIncidentRepository historique;
    private final SalleRepository salles;
    private final UserRepository users;
    private final ReservationRepository reservations;

    public ServiceIncident(IncidentRepository incidents, HistoriqueIncidentRepository historique,
                           SalleRepository salles, UserRepository users, ReservationRepository reservations) {
        this.incidents = incidents;
        this.historique = historique;
        this.salles = salles;
        this.users = users;
        this.reservations = reservations;
    }

    // ---------- S6-B1 : déclarer ----------

    @Transactional
    public IncidentResponse declarer(String email, IncidentRequest req) {
        User auteur = utilisateur(email);
        Salle salle = salles.findById(req.salleId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Salle introuvable"));
        Incident i = incidents.save(new Incident(req.type().name(), req.description().trim(), salle, auteur));
        historique.save(new HistoriqueIncident(i, auteur, "Incident déclaré"));
        return IncidentResponse.from(i);
    }

    // ---------- S6-B2 : consulter et traiter ----------

    /** Tous les filtres sont facultatifs ; les dates « du » et « au » sont incluses. */
    @Transactional(readOnly = true)
    public List<IncidentResponse> lister(Long salleId, TypeIncident type, StatutIncident statut,
                                         LocalDate du, LocalDate au) {
        return incidents.findAllByOrderByDateCreationDesc().stream()
                .filter(i -> salleId == null || i.getSalle().getId().equals(salleId))
                .filter(i -> type == null || i.getType().equals(type.name()))
                .filter(i -> statut == null || i.getStatut() == statut)
                .filter(i -> du == null || !i.getDateCreation().toLocalDate().isBefore(du))
                .filter(i -> au == null || !i.getDateCreation().toLocalDate().isAfter(au))
                .map(IncidentResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public IncidentDetailResponse detail(Long id) {
        Incident i = trouver(id);
        return new IncidentDetailResponse(IncidentResponse.from(i),
                historique.findByIncidentIdOrderByDateAscIdAsc(id).stream().map(EvenementResponse::from).toList());
    }

    /** Seules transitions permises : OUVERT -> EN_COURS -> RESOLU. */
    @Transactional
    public IncidentResponse changerStatut(String emailAdmin, Long id, StatutIncident nouveau) {
        User admin = utilisateur(emailAdmin);
        Incident i = trouver(id);
        boolean permis = (i.getStatut() == StatutIncident.OUVERT && nouveau == StatutIncident.EN_COURS)
                || (i.getStatut() == StatutIncident.EN_COURS && nouveau == StatutIncident.RESOLU);
        if (!permis) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Transition impossible : " + i.getStatut() + " vers " + nouveau);
        }
        i.setStatut(nouveau);
        i.setTraitePar(admin);
        if (nouveau == StatutIncident.RESOLU) i.setDateResolution(LocalDateTime.now());
        historique.save(new HistoriqueIncident(i, admin, null));
        return IncidentResponse.from(i);
    }

    /**
     * Problème grave : la salle devient non réservable. Les réservations existantes ne sont pas
     * annulées automatiquement, leur nombre est renvoyé pour que l'admin les traite.
     */
    @Transactional
    public HorsServiceResponse mettreHorsService(String emailAdmin, Long id) {
        User admin = utilisateur(emailAdmin);
        Incident i = trouver(id);
        if (i.getStatut() == StatutIncident.RESOLU) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cet incident est déjà résolu");
        }
        // Même verrou que la réservation : pas de réservation créée pendant la mise hors service
        Salle salle = salles.findByIdForUpdate(i.getSalle().getId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Salle introuvable"));
        if (salle.getEtat() == EtatSalle.HORS_SERVICE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "La salle est déjà hors service");
        }
        salle.setEtat(EtatSalle.HORS_SERVICE);
        historique.save(new HistoriqueIncident(i, admin, "Salle mise hors service"));
        int aVenir = reservations.aVenirSalle(salle.getId(),
                List.of(StatutReservation.CONFIRMEE, StatutReservation.EN_ATTENTE), LocalDateTime.now()).size();
        return new HorsServiceResponse(IncidentResponse.from(i), aVenir);
    }

    private Incident trouver(Long id) {
        return incidents.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Incident introuvable"));
    }

    private User utilisateur(String email) {
        return users.findByEmail(email).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur introuvable"));
    }
}
