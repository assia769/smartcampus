package ma.ensak.smartcampus.notification;

import ma.ensak.smartcampus.service.ServiceEnvoiNotification;
import ma.ensak.smartcampus.service.ServiceRappel;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Tâches planifiées. Les deux méthodes s'exécutent sur le même fil : elles ne se chevauchent jamais.
 * Chaque élément est traité dans sa propre transaction : une erreur n'empêche pas les suivants,
 * et l'élément en erreur sera repris au passage suivant.
 */
@Component
public class NotificationScheduler {

    private static final Logger log = LoggerFactory.getLogger(NotificationScheduler.class);

    private final ServiceRappel rappels;
    private final ServiceEnvoiNotification envois;

    public NotificationScheduler(ServiceRappel rappels, ServiceEnvoiNotification envois) {
        this.rappels = rappels;
        this.envois = envois;
    }

    @Scheduled(initialDelay = 20_000, fixedDelayString = "${app.notifications.rappel-intervalle-ms:60000}")
    public void genererRappels() {
        List<Long> ids;
        try {
            ids = rappels.aRappeler();
        } catch (Exception e) {
            log.error("Recherche des rappels impossible : {}", e.getMessage());
            return;
        }
        for (Long id : ids) {
            try {
                if (rappels.rappeler(id)) log.info("Rappel créé pour la réservation {}", id);
            } catch (Exception e) {
                log.error("Rappel impossible pour la réservation {} (nouvel essai au prochain passage) : {}",
                        id, e.getMessage());
            }
        }
    }

    @Scheduled(initialDelay = 25_000, fixedDelayString = "${app.notifications.envoi-intervalle-ms:30000}")
    public void expedierEmails() {
        List<Long> ids;
        try {
            ids = envois.aExpedier();
        } catch (Exception e) {
            log.error("Recherche des envois impossible : {}", e.getMessage());
            return;
        }
        for (Long id : ids) {
            try {
                envois.expedier(id);
            } catch (Exception e) {
                log.error("Traitement de la notification {} impossible : {}", id, e.getMessage());
            }
        }
    }
}