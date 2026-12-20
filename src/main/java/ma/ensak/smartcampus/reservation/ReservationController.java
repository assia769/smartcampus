package ma.ensak.smartcampus.reservation;

import jakarta.validation.Valid;
import ma.ensak.smartcampus.dto.ReservationDtos.*;
import ma.ensak.smartcampus.dto.SalleDtos.SalleResponse;
import ma.ensak.smartcampus.enums.StatutReservation;
import ma.ensak.smartcampus.enums.TypeSalle;
import ma.ensak.smartcampus.service.ServiceReservation;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/reservations")
public class ReservationController {

    private final ServiceReservation service;

    public ReservationController(ServiceReservation service) {
        this.service = service;
    }

    // ----- Étudiant / enseignant / admin -----

    @PostMapping
    @PreAuthorize("hasAnyRole('ETUDIANT','ENSEIGNANT','ADMIN')")
    public ResponseEntity<ReservationResponse> creer(Authentication auth, @Valid @RequestBody ReservationRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.creer(auth.getName(), req));
    }

    @GetMapping("/mes")
    @PreAuthorize("hasAnyRole('ETUDIANT','ENSEIGNANT','ADMIN')")
    public List<ReservationResponse> mes(Authentication auth) {
        return service.mes(auth.getName());
    }

    /** Matériel encore disponible, proposé dans le formulaire de réservation. */
    @GetMapping("/materiel")
    @PreAuthorize("hasAnyRole('ETUDIANT','ENSEIGNANT','ADMIN')")
    public List<MaterielDisponible> materiel() {
        return service.materielDisponible();
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ETUDIANT','ENSEIGNANT','ADMIN')")
    public ReservationResponse annuler(Authentication auth, @PathVariable Long id) {
        return service.annuler(auth.getName(), id);
    }

    // ----- Consultation : tout utilisateur connecté -----

    @GetMapping("/disponibles")
    public List<SalleResponse> disponibles(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime debut,
            @RequestParam int dureeMinutes,
            @RequestParam(required = false) TypeSalle type,
            @RequestParam(required = false) Integer capaciteMin) {
        return service.disponibles(debut, dureeMinutes, type, capaciteMin);
    }

    @GetMapping("/suggestions")
    public List<SalleResponse> suggestions(
            @RequestParam Long salleId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime debut,
            @RequestParam int dureeMinutes) {
        return service.suggestions(salleId, debut, dureeMinutes);
    }

    @GetMapping("/salle/{salleId}/calendrier")
    public List<CreneauResponse> calendrier(
            @PathVariable Long salleId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate semaine) {
        return service.calendrier(salleId, semaine);
    }

    // ----- S5-B2 : alternatives, calendrier de la semaine, historique d'une salle -----

    /** Ex. : /alternatives?salleId=3&debut=2026-12-21T10:00:00&dureeMinutes=120&capaciteMin=25&equipements=Projecteur&equipements=Climatisation */
    @GetMapping("/alternatives")
    public AlternativesResponse alternatives(
            @RequestParam(required = false) Long salleId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime debut,
            @RequestParam int dureeMinutes,
            @RequestParam(required = false) Integer capaciteMin,
            @RequestParam(required = false) TypeSalle type,
            @RequestParam(required = false) List<String> equipements) {
        return service.alternatives(salleId, debut, dureeMinutes, capaciteMin, type, equipements);
    }

    /** Toutes les salles réservées sur la semaine contenant la date (visible par tous les connectés). */
    @GetMapping("/calendrier")
    public List<CreneauSalleResponse> calendrierSemaine(
            Authentication auth,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate semaine) {
        return service.calendrierSemaine(auth.getName(), semaine);
    }

    /** Réservations passées et à venir d'une salle (noms visibles pour l'admin et le titulaire seulement). */
    @GetMapping("/salle/{salleId}/historique")
    public HistoriqueSalleResponse historique(Authentication auth, @PathVariable Long salleId) {
        return service.historique(auth.getName(), salleId);
    }

    /** Agenda d'une salle sur la semaine contenant la date (pour voir quand elle est libre). */
    @GetMapping("/salle/{salleId}/agenda")
    public AgendaSalleResponse agenda(
            Authentication auth,
            @PathVariable Long salleId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate semaine) {
        return service.agendaSalle(auth.getName(), salleId, semaine);
    }

    // ----- Admin : validation des amphis -----

    @GetMapping("/en-attente")
    @PreAuthorize("hasRole('ADMIN')")
    public List<ReservationResponse> enAttente() {
        return service.enAttente();
    }

    @PostMapping("/{id}/valider")
    @PreAuthorize("hasRole('ADMIN')")
    public ReservationResponse valider(Authentication auth, @PathVariable Long id) {
        return service.valider(auth.getName(), id);
    }

    @PostMapping("/{id}/refuser")
    @PreAuthorize("hasRole('ADMIN')")
    public ReservationResponse refuser(Authentication auth, @PathVariable Long id,
                                       @Valid @RequestBody RefusRequest req) {
        return service.refuser(auth.getName(), id, req.motif());
    }

    // ----- Admin : recherche et annulation administrative (S5-A2) -----

    @GetMapping("/admin")
    @PreAuthorize("hasRole('ADMIN')")
    public List<ReservationResponse> toutes(@RequestParam(required = false) String q,
                                            @RequestParam(required = false) StatutReservation statut) {
        return service.toutes(q, statut);
    }

    @PostMapping("/{id}/annuler-admin")
    @PreAuthorize("hasRole('ADMIN')")
    public ReservationResponse annulerAdmin(Authentication auth, @PathVariable Long id,
                                            @Valid @RequestBody AnnulationAdminRequest req) {
        return service.annulerParAdmin(auth.getName(), id, req.motif());
    }
}