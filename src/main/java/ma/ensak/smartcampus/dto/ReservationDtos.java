package ma.ensak.smartcampus.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import ma.ensak.smartcampus.dto.SalleDtos.SalleResponse;
import ma.ensak.smartcampus.entity.Reservation;
import ma.ensak.smartcampus.enums.EtatSalle;
import ma.ensak.smartcampus.enums.StatutReservation;
import ma.ensak.smartcampus.enums.TypeSalle;

import java.time.LocalDateTime;
import java.util.List;

public class ReservationDtos {

    // ---------- S5-C3 : matériel ----------

    public record LigneMaterielRequest(
            @NotNull(message = "L'article est obligatoire") Long materielId,
            @NotNull(message = "La quantité est obligatoire")
            @Min(value = 1, message = "La quantité doit être au moins 1") Integer quantite) {}

    public record MaterielDisponible(Long id, String designation, int quantiteDisponible, String etat) {}

    public record LigneMaterielResponse(Long materielId, String designation, int quantite) {}

    // ---------- Réservations ----------

    public record ReservationRequest(
            @NotNull(message = "La salle est obligatoire") Long salleId,
            @NotNull(message = "La date et l'heure de début sont obligatoires") LocalDateTime dateDebut,
            @NotNull(message = "La durée est obligatoire")
            @Min(value = 30, message = "La durée minimale est de 30 minutes") Integer dureeMinutes,
            @Size(max = 500, message = "Le motif ne doit pas dépasser 500 caractères") String motif,
            @Valid List<LigneMaterielRequest> materiels) {}

    public record RefusRequest(
            @NotBlank(message = "Le motif du refus est obligatoire")
            @Size(max = 500, message = "Le motif ne doit pas dépasser 500 caractères") String motif) {}

    /** S5-A2 : annulation administrative, motif obligatoire. */
    public record AnnulationAdminRequest(
            @NotBlank(message = "Le motif de l'annulation est obligatoire")
            @Size(max = 500, message = "Le motif ne doit pas dépasser 500 caractères") String motif) {}

    public record CreneauResponse(LocalDateTime dateDebut, LocalDateTime dateFin) {}

    public record ReservationResponse(Long id, Long salleId, String salleNom, String batiment,
                                      TypeSalle typeSalle, LocalDateTime dateDebut, LocalDateTime dateFin,
                                      StatutReservation statut, String motif, String motifRefus,
                                      String demandeurNom, String demandeurEmail,
                                      LocalDateTime dateCreation, boolean conflit,
                                      List<LigneMaterielResponse> materiels,
                                      String annuleePar, LocalDateTime dateAnnulation, String motifAnnulation) {
        public static ReservationResponse from(Reservation r, boolean conflit) {
            List<LigneMaterielResponse> lignes = r.getLignesMateriel().stream()
                    .map(l -> new LigneMaterielResponse(l.getMateriel().getId(),
                            l.getMateriel().getDesignation(), l.getQuantite()))
                    .toList();
            return new ReservationResponse(r.getId(), r.getSalle().getId(), r.getSalle().getNom(),
                    r.getSalle().getBatiment(), r.getSalle().getType(), r.getDateDebut(), r.getDateFin(),
                    r.getStatut(), r.getMotif(), r.getMotifRefus(), r.getUtilisateur().getNom(),
                    r.getUtilisateur().getEmail(), r.getDateCreation(), conflit, lignes,
                    r.getAnnulePar() != null ? r.getAnnulePar().getNom() : null,
                    r.getDateAnnulation(), r.getMotifAnnulation());
        }
    }

    // ---------- S5-B2 : alternatives, calendrier de la semaine, historique d'une salle ----------

    /** Une salle libre proposée à la place de la salle demandée. */
    public record AlternativeResponse(SalleResponse salle, boolean memeBatiment, int placesEnPlus) {}

    /** Résultat de la recherche d'alternatives sur un créneau choisi. */
    public record AlternativesResponse(boolean salleOccupee, int capaciteDemandee,
                                       List<AlternativeResponse> alternatives) {}

    /**
     * Créneau occupé, visible par tous. Le nom du demandeur n'est renseigné que pour
     * l'administrateur et pour le titulaire de la réservation.
     */
    public record CreneauSalleResponse(Long salleId, String salleNom, String batiment,
                                       LocalDateTime dateDebut, LocalDateTime dateFin,
                                       boolean mienne, String demandeur) {}

    public record ReservationSalleItem(Long id, LocalDateTime dateDebut, LocalDateTime dateFin,
                                       StatutReservation statut, String motif, String demandeur,
                                       boolean mienne) {}

    public record HistoriqueSalleResponse(Long salleId, String salleNom, String batiment, EtatSalle etat,
                                          List<ReservationSalleItem> aVenir,
                                          List<ReservationSalleItem> passees) {}

    /** Agenda d'une salle sur une semaine : infos de la salle + ses réservations (confirmées et en attente). */
    public record AgendaSalleResponse(Long salleId, String salleNom, String batiment, EtatSalle etat,
                                      List<ReservationSalleItem> reservations) {}
}