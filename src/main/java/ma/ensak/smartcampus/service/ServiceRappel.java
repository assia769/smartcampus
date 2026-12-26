package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.entity.Reservation;
import ma.ensak.smartcampus.entity.ReservationRepository;
import ma.ensak.smartcampus.enums.Role;
import ma.ensak.smartcampus.enums.StatutReservation;
import ma.ensak.smartcampus.enums.TypeNotification;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

/** S6-C3 : rappel avant le début d'une réservation confirmée (par défaut 2 heures avant). */
@Service
public class ServiceRappel {

    private final ReservationRepository reservations;
    private final ServiceNotification notifications;
    private final long delaiMinutes;

    public ServiceRappel(ReservationRepository reservations, ServiceNotification notifications,
                         @Value("${app.notifications.rappel-delai-minutes:120}") long delaiMinutes) {
        this.reservations = reservations;
        this.notifications = notifications;
        this.delaiMinutes = delaiMinutes;
    }

    /** Réservations confirmées qui commencent dans le délai et n'ont pas encore reçu de rappel. */
    @Transactional(readOnly = true)
    public List<Long> aRappeler() {
        LocalDateTime maintenant = LocalDateTime.now();
        return reservations.aRappeler(StatutReservation.CONFIRMEE, maintenant,
                maintenant.plusMinutes(delaiMinutes), Role.ADMIN, TypeNotification.RAPPEL);
    }

    /**
     * Crée le rappel d'UNE réservation, dans sa propre transaction.
     * Le verrou sur la réservation la sérialise avec une annulation simultanée :
     * une réservation annulée ne reçoit jamais de rappel.
     */
    @Transactional
    public boolean rappeler(Long reservationId) {
        Reservation r = reservations.findByIdForUpdate(reservationId).orElse(null);
        if (r == null || r.getStatut() != StatutReservation.CONFIRMEE) return false;
        LocalDateTime maintenant = LocalDateTime.now();
        if (!r.getDateDebut().isAfter(maintenant)) return false;
        return notifications.rappel(r, Duration.between(maintenant, r.getDateDebut()).toMinutes());
    }
}