package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.entity.Notification;
import ma.ensak.smartcampus.entity.NotificationRepository;
import ma.ensak.smartcampus.entity.Reservation;
import ma.ensak.smartcampus.entity.Salle;
import ma.ensak.smartcampus.entity.User;
import ma.ensak.smartcampus.enums.EtatSalle;
import ma.ensak.smartcampus.enums.Role;
import ma.ensak.smartcampus.enums.StatutEnvoi;
import ma.ensak.smartcampus.enums.StatutReservation;
import ma.ensak.smartcampus.enums.TypeNotification;
import ma.ensak.smartcampus.enums.TypeSalle;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.data.domain.Pageable;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static ma.ensak.smartcampus.service.TestData.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** S8-C3 / S7-C3 : suivi des envois (EN_ATTENTE, ENVOYE, ECHEC), nouvelles tentatives et traçabilité. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ServiceEnvoiNotificationTest {

    @Mock NotificationRepository repo;
    @Mock JavaMailSender mailer;

    private ServiceEnvoiNotification service;
    private Notification notification;

    @BeforeEach
    void init() {
        service = new ServiceEnvoiNotification(repo, mailer, true, 3, 2, "no-reply@smartcampus.local");

        User prof = user(1L, "prof@ensak.ma", Role.ENSEIGNANT);
        Salle s101 = salle(10L, "Salle 101", TypeSalle.SALLE, EtatSalle.DISPONIBLE);
        Reservation r = reservation(100L, prof, s101, dansTroisJours(8), dansTroisJours(9),
                StatutReservation.CONFIRMEE);
        // true : notification à envoyer par e-mail (statut EN_ATTENTE)
        notification = new Notification(TypeNotification.CONFIRMATION, "Réservation confirmée",
                "Votre réservation est confirmée.", prof, r, true);
        when(repo.findByIdForUpdate(1L)).thenReturn(Optional.of(notification));
    }

    // =====================================================================
    //  Envoi réussi
    // =====================================================================

    @Test
    void envoiReussi_laNotificationPasseAEnvoyeEtLeMailEstAdresseAuBonDestinataire() {
        assertEquals(StatutEnvoi.EN_ATTENTE, notification.getStatutEnvoi());

        service.expedier(1L);

        assertEquals(StatutEnvoi.ENVOYE, notification.getStatutEnvoi());
        assertEquals(1, notification.getTentatives());
        assertNotNull(notification.getDateEnvoi());
        assertNull(notification.getDerniereErreur());

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailer).send(captor.capture());
        SimpleMailMessage mail = captor.getValue();
        assertArrayEquals(new String[] {"prof@ensak.ma"}, mail.getTo());
        assertEquals("no-reply@smartcampus.local", mail.getFrom());
        assertTrue(mail.getSubject().startsWith("[SmartCampus]"));
        assertTrue(mail.getText().contains("Votre réservation est confirmée."));
    }

    // =====================================================================
    //  Échec : traçable, la réservation n'est jamais touchée
    // =====================================================================

    @Test
    void echecDEnvoi_estTraceAvecLaCauseEtLeNombreDeTentatives() {
        doThrow(new MailSendException("SMTP indisponible")).when(mailer).send(any(SimpleMailMessage.class));

        service.expedier(1L);   // ne lève aucune exception : un échec d'e-mail n'annule rien

        assertEquals(StatutEnvoi.ECHEC, notification.getStatutEnvoi());
        assertEquals(1, notification.getTentatives());
        assertNotNull(notification.getDateDernierEssai());
        assertNull(notification.getDateEnvoi());
        assertTrue(notification.getDerniereErreur().contains("SMTP indisponible"),
                notification.getDerniereErreur());
    }

    @Test
    void echecPuisSucces_laNotificationFinitEnvoyeeEtLErreurEstEffacee() {
        doThrow(new MailSendException("SMTP indisponible")).doNothing()
                .when(mailer).send(any(SimpleMailMessage.class));

        service.expedier(1L);
        assertEquals(StatutEnvoi.ECHEC, notification.getStatutEnvoi());

        service.expedier(1L);   // nouvelle tentative

        assertEquals(StatutEnvoi.ENVOYE, notification.getStatutEnvoi());
        assertEquals(2, notification.getTentatives());
        assertNull(notification.getDerniereErreur());
    }

    @Test
    void troisEchecsConsecutifs_comptentTroisTentatives() {
        doThrow(new MailSendException("SMTP indisponible")).when(mailer).send(any(SimpleMailMessage.class));

        service.expedier(1L);
        service.expedier(1L);
        service.expedier(1L);

        assertEquals(StatutEnvoi.ECHEC, notification.getStatutEnvoi());
        assertEquals(3, notification.getTentatives());
    }

    @Test
    void messageDErreurTropLong_estTronquePourTenirEnBase() {
        notification.marquerEchec("x".repeat(2000));

        assertEquals(500, notification.getDerniereErreur().length());
    }

    // =====================================================================
    //  Pas de doublon
    // =====================================================================

    @Test
    void notificationDejaEnvoyee_nEstJamaisRenvoyee() {
        notification.marquerEnvoyee();

        service.expedier(1L);

        verify(mailer, never()).send(any(SimpleMailMessage.class));
        assertEquals(1, notification.getTentatives());   // inchangé
    }

    @Test
    void notificationIntrouvable_neFaitRien() {
        when(repo.findByIdForUpdate(404L)).thenReturn(Optional.empty());

        service.expedier(404L);

        verify(mailer, never()).send(any(SimpleMailMessage.class));
    }

    // =====================================================================
    //  Quelles notifications sont reprises ?
    // =====================================================================

    @Test
    void laRechercheReprendLesEnAttenteEtLesEchecsAvecLesTentativesRestantes() {
        when(repo.aExpedier(any(), anyInt(), any(), any(Pageable.class))).thenReturn(List.of(1L, 2L));

        List<Long> ids = service.aExpedier();

        assertEquals(List.of(1L, 2L), ids);
        ArgumentCaptor<LocalDateTime> avant = ArgumentCaptor.forClass(LocalDateTime.class);
        verify(repo).aExpedier(eq(List.of(StatutEnvoi.EN_ATTENTE, StatutEnvoi.ECHEC)), eq(3), avant.capture(),
                any(Pageable.class));
        // Délai entre deux essais : 2 minutes
        assertTrue(avant.getValue().isBefore(LocalDateTime.now().minusMinutes(1)));
    }

    @Test
    void canalEmailDesactive_aucunEnvoiNEstProgramme() {
        ServiceEnvoiNotification inactif =
                new ServiceEnvoiNotification(repo, mailer, false, 3, 2, "no-reply@smartcampus.local");

        assertFalse(inactif.estActif());
        assertTrue(inactif.aExpedier().isEmpty());
        verify(repo, never()).aExpedier(any(), anyInt(), any(), any(Pageable.class));
    }

    // =====================================================================
    //  Renvoi manuel par un administrateur
    // =====================================================================

    @Test
    void reprogrammer_remetLaNotificationAZero() {
        notification.marquerEchec("SMTP indisponible");

        notification.reprogrammer();

        assertEquals(StatutEnvoi.EN_ATTENTE, notification.getStatutEnvoi());
        assertEquals(0, notification.getTentatives());
        assertNull(notification.getDerniereErreur());
        assertNull(notification.getDateDernierEssai());
    }
}