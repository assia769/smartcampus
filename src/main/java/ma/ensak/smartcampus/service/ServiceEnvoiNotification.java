package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.entity.Notification;
import ma.ensak.smartcampus.entity.NotificationRepository;
import ma.ensak.smartcampus.enums.StatutEnvoi;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * S7-C3 : envoi des notifications par e-mail avec suivi (EN_ATTENTE, ENVOYE, ECHEC),
 * nouvelles tentatives et traçabilité de la dernière erreur.
 * Un échec d'e-mail n'affecte jamais la réservation : l'envoi se fait en dehors de sa transaction.
 */
@Service
public class ServiceEnvoiNotification {

    private static final Logger log = LoggerFactory.getLogger(ServiceEnvoiNotification.class);

    private final NotificationRepository repo;
    private final JavaMailSender mailer;
    private final boolean actif;
    private final int maxTentatives;
    private final long delaiRetentativeMinutes;
    private final String expediteur;

    public ServiceEnvoiNotification(NotificationRepository repo, JavaMailSender mailer,
                                    @Value("${app.notifications.email.enabled:false}") boolean actif,
                                    @Value("${app.notifications.email.max-tentatives:3}") int maxTentatives,
                                    @Value("${app.notifications.email.delai-retentative-minutes:2}") long delaiRetentativeMinutes,
                                    @Value("${app.mail.from:no-reply@smartcampus.local}") String expediteur) {
        this.repo = repo;
        this.mailer = mailer;
        this.actif = actif;
        this.maxTentatives = maxTentatives;
        this.delaiRetentativeMinutes = delaiRetentativeMinutes;
        this.expediteur = expediteur;
    }

    public boolean estActif() {
        return actif;
    }

    /** Notifications à envoyer (ou à réessayer). */
    @Transactional(readOnly = true)
    public List<Long> aExpedier() {
        if (!actif) return List.of();
        return repo.aExpedier(List.of(StatutEnvoi.EN_ATTENTE, StatutEnvoi.ECHEC), maxTentatives,
                LocalDateTime.now().minusMinutes(delaiRetentativeMinutes), PageRequest.of(0, 50));
    }

    /** Envoie UNE notification, dans sa propre transaction. */
    @Transactional
    public void expedier(Long id) {
        Notification n = repo.findByIdForUpdate(id).orElse(null);
        if (n == null || n.getStatutEnvoi() == StatutEnvoi.ENVOYE) return; // déjà envoyée : pas de doublon
        try {
            SimpleMailMessage mail = new SimpleMailMessage();
            mail.setFrom(expediteur);
            mail.setTo(n.getDestinataire().getEmail());
            mail.setSubject("[SmartCampus] " + n.getSujet());
            mail.setText(n.getMessage() + "\n\n— SmartCampus, ENSA Khouribga");
            mailer.send(mail);
            n.marquerEnvoyee();
        } catch (Exception e) {
            n.marquerEchec(e.getClass().getSimpleName() + " : " + e.getMessage());
            log.warn("Échec d'envoi de la notification {} (tentative {}/{}) : {}",
                    id, n.getTentatives(), maxTentatives, e.getMessage());
        }
    }
}