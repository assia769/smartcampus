package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.entity.Notification;
import ma.ensak.smartcampus.entity.NotificationRepository;
import ma.ensak.smartcampus.entity.Reservation;
import ma.ensak.smartcampus.entity.Salle;
import ma.ensak.smartcampus.entity.User;
import ma.ensak.smartcampus.entity.UserRepository;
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
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static ma.ensak.smartcampus.service.TestData.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * S8-C3 : confirmation, annulation, rappel, destinataire correct et non-duplication des messages.
 * L'unicité réelle (contrainte en base) est vérifiée par scripts/tests-api.ps1.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ServiceNotificationTest {

    @Mock NotificationRepository repo;
    @Mock UserRepository users;

    private ServiceNotification service;
    private User prof;
    private User etudiant;
    private User admin;
    private Salle s101;
    private Reservation reservationDuProf;

    @BeforeEach
    void init() {
        service = new ServiceNotification(repo, users);
        ReflectionTestUtils.setField(service, "emailActif", false);
        ReflectionTestUtils.setField(service, "maxTentatives", 3);

        prof = user(1L, "prof@ensak.ma", Role.ENSEIGNANT);
        etudiant = user(2L, "etudiant@ensak.ma", Role.ETUDIANT);
        admin = user(3L, "admin@ensak.ma", Role.ADMIN);
        s101 = salle(10L, "Salle 101", TypeSalle.SALLE, EtatSalle.DISPONIBLE);
        reservationDuProf = reservation(100L, prof, s101, dansTroisJours(8), dansTroisJours(9),
                StatutReservation.CONFIRMEE);

        when(repo.existsByDestinataireIdAndReservationIdAndType(anyLong(), anyLong(), any())).thenReturn(false);
        when(repo.save(any(Notification.class))).thenAnswer(i -> i.getArgument(0));
        when(users.findByEmail("prof@ensak.ma")).thenReturn(Optional.of(prof));
        when(users.findByEmail("etudiant@ensak.ma")).thenReturn(Optional.of(etudiant));
        when(users.findByEmail("admin@ensak.ma")).thenReturn(Optional.of(admin));
    }

    private Notification enregistree() {
        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(repo).save(captor.capture());
        return captor.getValue();
    }

    // =====================================================================
    //  Confirmation
    // =====================================================================

    @Test
    void confirmation_estPourLeTitulaireDeLaReservation() {
        service.confirmation(reservationDuProf);

        Notification n = enregistree();
        assertEquals(TypeNotification.CONFIRMATION, n.getType());
        assertSame(prof, n.getDestinataire());
        assertSame(reservationDuProf, n.getReservation());
        assertTrue(n.getMessage().contains("Salle 101"));
        assertTrue(n.getMessage().contains("confirmée"));
        assertEquals(StatutEnvoi.ENVOYE, n.getStatutEnvoi());   // cloche seule : envoyée dès la création
        assertNotNull(n.getDateEnvoi());
    }

    @Test
    void confirmation_pourUneReservationDeLAdmin_neCreeRien() {
        Reservation r = reservation(101L, admin, s101, dansTroisJours(10), dansTroisJours(11),
                StatutReservation.CONFIRMEE);

        service.confirmation(r);

        verify(repo, never()).save(any(Notification.class));
    }

    // =====================================================================
    //  Annulation
    // =====================================================================

    @Test
    void annulation_parLeProprietaire_messageALaPremierePersonne() {
        service.annulation(reservationDuProf, prof, null);

        Notification n = enregistree();
        assertEquals(TypeNotification.ANNULATION, n.getType());
        assertSame(prof, n.getDestinataire());
        assertTrue(n.getMessage().startsWith("Vous avez annulé"));
    }

    @Test
    void annulation_parLAdmin_leTitulaireEstPrevenuAvecLeMotif() {
        service.annulation(reservationDuProf, admin, "électricité");

        Notification n = enregistree();
        assertSame(prof, n.getDestinataire());   // le destinataire est le titulaire, jamais l'admin acteur
        assertTrue(n.getMessage().contains("annulée par l'administration"));
        assertTrue(n.getMessage().contains("Motif : électricité"));
    }

    @Test
    void annulation_parLAdminSansMotif_neContientPasDeMotif() {
        service.annulation(reservationDuProf, admin, "  ");

        assertFalse(enregistree().getMessage().contains("Motif"));
    }

    // =====================================================================
    //  Rappel
    // =====================================================================

    @Test
    void rappel_creeUneNotificationEtIndiqueLeDelai() {
        boolean cree = service.rappel(reservationDuProf, 90);

        assertTrue(cree);
        Notification n = enregistree();
        assertEquals(TypeNotification.RAPPEL, n.getType());
        assertSame(prof, n.getDestinataire());
        assertTrue(n.getMessage().contains("commence dans 1 h 30 min"), n.getMessage());
    }

    @Test
    void rappel_deuxHeuresPile() {
        service.rappel(reservationDuProf, 120);
        assertTrue(enregistree().getMessage().contains("commence dans 2 h"));
    }

    @Test
    void rappel_pourUneReservationDeLAdmin_neCreeRien() {
        Reservation r = reservation(101L, admin, s101, dansTroisJours(10), dansTroisJours(11),
                StatutReservation.CONFIRMEE);

        assertFalse(service.rappel(r, 120));
        verify(repo, never()).save(any(Notification.class));
    }

    // =====================================================================
    //  Non-duplication
    // =====================================================================

    @Test
    void doublon_laMemeNotificationNEstJamaisCreeeDeuxFois() {
        when(repo.existsByDestinataireIdAndReservationIdAndType(1L, 100L, TypeNotification.CONFIRMATION))
                .thenReturn(true);

        service.confirmation(reservationDuProf);

        verify(repo, never()).save(any(Notification.class));
    }

    @Test
    void doublon_unRappelDejaEnvoyeNEstPasRenvoye() {
        when(repo.existsByDestinataireIdAndReservationIdAndType(1L, 100L, TypeNotification.RAPPEL))
                .thenReturn(true);

        assertFalse(service.rappel(reservationDuProf, 90));
        verify(repo, never()).save(any(Notification.class));
    }

    @Test
    void doublon_leControlePorteSurDestinataireReservationEtType() {
        service.confirmation(reservationDuProf);

        verify(repo).existsByDestinataireIdAndReservationIdAndType(1L, 100L, TypeNotification.CONFIRMATION);
    }

    @Test
    void unRappelNeBloquePasLaConfirmationDeLaMemeReservation() {
        // Même réservation, types différents : deux notifications légitimes
        service.rappel(reservationDuProf, 90);
        service.confirmation(reservationDuProf);

        verify(repo, times(2)).save(any(Notification.class));
    }

    // =====================================================================
    //  Canal e-mail : suivi de l'envoi
    // =====================================================================

    @Test
    void canalEmailActif_laNotificationAttendSonEnvoi() {
        ReflectionTestUtils.setField(service, "emailActif", true);

        service.confirmation(reservationDuProf);

        Notification n = enregistree();
        assertEquals(StatutEnvoi.EN_ATTENTE, n.getStatutEnvoi());
        assertNull(n.getDateEnvoi());
        assertEquals(0, n.getTentatives());
    }

    // =====================================================================
    //  Consultation : chacun ne voit que ce qui le concerne
    // =====================================================================

    @Test
    void lister_unEtudiantVoitConfirmationRappelEtAnnulation() {
        service.lister("etudiant@ensak.ma");

        verify(repo).findTop50ByDestinataireIdAndTypeInOrderByDateCreationDesc(eq(2L),
                eq(List.of(TypeNotification.CONFIRMATION, TypeNotification.RAPPEL, TypeNotification.ANNULATION)));
    }

    @Test
    void lister_lAdminNeVoitQueLesDemandesDAmphi() {
        service.lister("admin@ensak.ma");

        verify(repo).findTop50ByDestinataireIdAndTypeInOrderByDateCreationDesc(eq(3L),
                eq(List.of(TypeNotification.DEMANDE_AMPHI)));
    }

    @Test
    void marquerLue_laNotificationDUnAutreUtilisateur_estIntrouvable404() {
        when(repo.findByIdAndDestinataireId(5L, 2L)).thenReturn(Optional.empty());

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.marquerLue("etudiant@ensak.ma", 5L));

        assertEquals(404, ex.getStatusCode().value());
    }

    @Test
    void marquerLue_marqueLaNotificationDuDestinataire() {
        Notification n = new Notification(TypeNotification.CONFIRMATION, "Sujet", "Message", etudiant,
                reservationDuProf);
        when(repo.findByIdAndDestinataireId(5L, 2L)).thenReturn(Optional.of(n));

        service.marquerLue("etudiant@ensak.ma", 5L);

        assertTrue(n.isLue());
    }

    @Test
    void renvoyer_uneNotificationQuiNEstPasEnEchec_409() {
        Notification n = new Notification(TypeNotification.CONFIRMATION, "Sujet", "Message", prof,
                reservationDuProf);   // ENVOYE
        when(repo.findById(7L)).thenReturn(Optional.of(n));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> service.renvoyer(7L));

        assertEquals(409, ex.getStatusCode().value());
    }

    @Test
    void renvoyer_uneNotificationEnEchec_repartDeZero() {
        Notification n = new Notification(TypeNotification.CONFIRMATION, "Sujet", "Message", prof,
                reservationDuProf, true);
        n.marquerEchec("SMTP indisponible");
        when(repo.findById(7L)).thenReturn(Optional.of(n));

        service.renvoyer(7L);

        assertEquals(StatutEnvoi.EN_ATTENTE, n.getStatutEnvoi());
        assertEquals(0, n.getTentatives());
        assertNull(n.getDerniereErreur());
    }
}