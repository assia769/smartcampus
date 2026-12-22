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
}