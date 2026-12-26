package ma.ensak.smartcampus.dto;

import jakarta.validation.constraints.*;
import ma.ensak.smartcampus.entity.HistoriqueIncident;
import ma.ensak.smartcampus.entity.Incident;
import ma.ensak.smartcampus.enums.EtatSalle;
import ma.ensak.smartcampus.enums.StatutIncident;
import ma.ensak.smartcampus.enums.TypeIncident;

import java.time.LocalDateTime;
import java.util.List;

public class IncidentDtos {

    public record IncidentRequest(
            @NotNull(message = "La salle est obligatoire") Long salleId,
            @NotNull(message = "Le type est obligatoire") TypeIncident type,
            @NotBlank(message = "La description est obligatoire")
            @Size(max = 2000, message = "La description ne doit pas dépasser 2000 caractères") String description) {}

    public record StatutIncidentRequest(
            @NotNull(message = "Le statut est obligatoire") StatutIncident statut) {}

    public record IncidentResponse(Long id, Long salleId, String salleNom, String batiment, EtatSalle etatSalle,
                                   String type, String description, StatutIncident statut,
                                   String declarantNom, String declarantEmail, String traiteParNom,
                                   LocalDateTime dateCreation, LocalDateTime dateResolution) {
        public static IncidentResponse from(Incident i) {
            return new IncidentResponse(i.getId(), i.getSalle().getId(), i.getSalle().getNom(),
                    i.getSalle().getBatiment(), i.getSalle().getEtat(), i.getType(), i.getDescription(),
                    i.getStatut(), i.getDeclarant().getNom(), i.getDeclarant().getEmail(),
                    i.getTraitePar() != null ? i.getTraitePar().getNom() : null,
                    i.getDateCreation(), i.getDateResolution());
        }
    }

    public record EvenementResponse(StatutIncident statut, String auteur, LocalDateTime date, String commentaire) {
        public static EvenementResponse from(HistoriqueIncident h) {
            return new EvenementResponse(h.getStatut(), h.getAuteur().getNom(), h.getDate(), h.getCommentaire());
        }
    }

    public record IncidentDetailResponse(IncidentResponse incident, List<EvenementResponse> historique) {}

    /** reservationsAVenir : réservations que l'admin doit encore annuler ou refuser. */
    public record HorsServiceResponse(IncidentResponse incident, int reservationsAVenir) {}
}
