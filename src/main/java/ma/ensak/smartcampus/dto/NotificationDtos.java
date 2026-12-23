package ma.ensak.smartcampus.dto;

import ma.ensak.smartcampus.entity.Notification;
import ma.ensak.smartcampus.enums.TypeNotification;

import java.time.LocalDateTime;

public class NotificationDtos {

    public record NotificationResponse(Long id, TypeNotification type, String sujet, String message,
                                       LocalDateTime dateCreation, boolean lue, Long reservationId) {
        public static NotificationResponse from(Notification n) {
            return new NotificationResponse(n.getId(), n.getType(), n.getSujet(), n.getMessage(),
                    n.getDateCreation(), n.isLue(), n.getReservation().getId());
        }
    }

    public record NombreNonLues(long count) {}

    /** Vue administrateur d'un envoi en échec. « definitif » : plus aucune tentative automatique. */
    public record EchecResponse(Long id, TypeNotification type, String sujet, String destinataire,
                                int tentatives, String derniereErreur, LocalDateTime dateDernierEssai,
                                boolean definitif) {
        public static EchecResponse from(Notification n, int maxTentatives) {
            return new EchecResponse(n.getId(), n.getType(), n.getSujet(), n.getDestinataire().getEmail(),
                    n.getTentatives(), n.getDerniereErreur(), n.getDateDernierEssai(),
                    n.getTentatives() >= maxTentatives);
        }
    }
}