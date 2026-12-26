package ma.ensak.smartcampus.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import ma.ensak.smartcampus.entity.Feedback;
import ma.ensak.smartcampus.enums.Role;

import java.time.LocalDateTime;
import java.util.List;

public class FeedbackDtos {

    public record FeedbackRequest(
            @NotNull(message = "La note est obligatoire")
            @Min(value = 1, message = "La note doit être comprise entre 1 et 5")
            @Max(value = 5, message = "La note doit être comprise entre 1 et 5") Integer note,
            @Size(max = 2000, message = "Le commentaire ne doit pas dépasser 2000 caractères") String commentaire) {}

    public record FeedbackResponse(Long id, int note, String commentaire, LocalDateTime dateCreation,
                                   String auteurNom, String auteurEmail, Role auteurRole) {
        public static FeedbackResponse from(Feedback f) {
            return new FeedbackResponse(f.getId(), f.getNote(), f.getCommentaire(), f.getDateCreation(),
                    f.getUtilisateur().getNom(), f.getUtilisateur().getEmail(), f.getUtilisateur().getRole());
        }
    }

    /** repartition[0] = nombre de notes « 1 », ..., repartition[4] = nombre de notes « 5 ». */
    public record FeedbackListeResponse(double moyenne, long total, List<Long> repartition,
                                        List<FeedbackResponse> items) {}
}