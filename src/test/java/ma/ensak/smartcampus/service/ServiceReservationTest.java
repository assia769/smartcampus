package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.dto.ReservationDtos.ReservationRequest;
import ma.ensak.smartcampus.dto.ReservationDtos.ReservationResponse;
import ma.ensak.smartcampus.entity.MaterielRepository;
import ma.ensak.smartcampus.entity.Reservation;
import ma.ensak.smartcampus.entity.ReservationRepository;
import ma.ensak.smartcampus.entity.Salle;
import ma.ensak.smartcampus.entity.SalleRepository;
import ma.ensak.smartcampus.entity.User;
import ma.ensak.smartcampus.entity.UserRepository;
import ma.ensak.smartcampus.enums.EtatSalle;
import ma.ensak.smartcampus.enums.Role;
import ma.ensak.smartcampus.enums.StatutReservation;
import ma.ensak.smartcampus.enums.TypeSalle;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.function.Executable;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Optional;

import static ma.ensak.smartcampus.service.TestData.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * S8-C1 : règles de réservation, conflits et transitions de statut.
 * Les accès base de données sont simulés : seule la logique de ServiceReservation est testée.
 * Le calcul SQL du chevauchement et la concurrence sont couverts par scripts/tests-api.ps1.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ServiceReservationTest {

    @Mock ReservationRepository reservations;
    @Mock SalleRepository salles;
    @Mock UserRepository users;
    @Mock MaterielRepository materiels;
    @Mock ServiceNotification notifications;

    private ServiceReservation service;
    private User prof;
    private User etudiant;
    private User admin;
    private Salle s101;
    private Salle amphiB;
    private Salle s202;

    @BeforeEach
    void init() {
        service = new ServiceReservation(reservations, salles, users, materiels, notifications, 240);

        prof = user(1L, "prof@ensak.ma", Role.ENSEIGNANT);
        etudiant = user(2L, "etudiant@ensak.ma", Role.ETUDIANT);
        admin = user(3L, "admin@ensak.ma", Role.ADMIN);
        s101 = salle(10L, "Salle 101", TypeSalle.SALLE, EtatSalle.DISPONIBLE);
        amphiB = salle(20L, "Amphi B", TypeSalle.AMPHITHEATRE, EtatSalle.DISPONIBLE);
        s202 = salle(30L, "Salle 202", TypeSalle.SALLE, EtatSalle.HORS_SERVICE);

        when(users.findByEmail("prof@ensak.ma")).thenReturn(Optional.of(prof));
        when(users.findByEmail("etudiant@ensak.ma")).thenReturn(Optional.of(etudiant));
        when(users.findByEmail("admin@ensak.ma")).thenReturn(Optional.of(admin));

        when(salles.findByIdForUpdate(10L)).thenReturn(Optional.of(s101));
        when(salles.findByIdForUpdate(20L)).thenReturn(Optional.of(amphiB));
        when(salles.findByIdForUpdate(30L)).thenReturn(Optional.of(s202));

        // Par défaut : aucun conflit
        when(reservations.compterChevauchements(anyLong(), any(), any(), any())).thenReturn(0L);
        when(reservations.save(any(Reservation.class))).thenAnswer(i -> i.getArgument(0));
    }

    /** ADAPTE ICI si ton record ReservationRequest n'a pas cet ordre de champs. */
    private ReservationRequest req(Long salleId, LocalDateTime debut, int duree, String motif) {
        return new ReservationRequest(salleId, debut, duree, motif, null);
    }

    private void assertRefus(int statut, String fragment, Executable action) {
        ResponseStatusException ex = assertThrows(ResponseStatusException.class, action);
        assertEquals(statut, ex.getStatusCode().value(), "Message reçu : " + ex.getReason());
        if (fragment != null) {
            assertTrue(ex.getReason() != null && ex.getReason().contains(fragment),
                    "Message attendu contenant « " + fragment + " », reçu : " + ex.getReason());
        }
    }

    // =====================================================================
    //  Réservation valide
    // =====================================================================

    @Test
    void salleLibre_laReservationEstConfirmeeEtNotifiee() {
        ReservationResponse r = service.creer("prof@ensak.ma", req(10L, dansTroisJours(10), 60, null));

        assertEquals(StatutReservation.CONFIRMEE, r.statut());
        verify(notifications).confirmation(any(Reservation.class));
        verify(notifications, never()).demandeAmphi(any(Reservation.class));
    }

    @Test
    void heureDeFinEstDebutPlusDuree() {
        LocalDateTime debut = dansTroisJours(10);
        ReservationResponse r = service.creer("prof@ensak.ma", req(10L, debut, 90, null));

        assertEquals(debut, r.dateDebut());
        assertEquals(debut.plusMinutes(90), r.dateFin());
    }

    @Test
    void laReservationEstLieeAuBonUtilisateurEtALaBonneSalle() {
        service.creer("etudiant@ensak.ma", req(10L, dansTroisJours(10), 60, null));

        var captor = org.mockito.ArgumentCaptor.forClass(Reservation.class);
        verify(reservations).save(captor.capture());
        assertSame(etudiant, captor.getValue().getUtilisateur());
        assertSame(s101, captor.getValue().getSalle());
    }

    @Test
    void finExactementA20h_estAcceptee() {
        ReservationResponse r = service.creer("prof@ensak.ma", req(10L, dansTroisJours(19), 60, null));
        assertEquals(StatutReservation.CONFIRMEE, r.statut());
    }

    // =====================================================================
    //  Conflits
    // =====================================================================

    @Test
    void chevauchementAvecUneReservationConfirmee_estRefuse409() {
        when(reservations.compterChevauchements(eq(10L), eq(StatutReservation.CONFIRMEE), any(), any()))
                .thenReturn(1L);

        assertRefus(409, "Créneau déjà réservé",
                () -> service.creer("etudiant@ensak.ma", req(10L, dansTroisJours(10), 60, null)));

        verify(reservations, never()).save(any(Reservation.class));
        verify(notifications, never()).confirmation(any(Reservation.class));
    }

    @Test
    void seulesLesReservationsConfirmeesBloquentLeCreneau() {
        service.creer("prof@ensak.ma", req(10L, dansTroisJours(10), 60, null));

        verify(reservations).compterChevauchements(eq(10L), eq(StatutReservation.CONFIRMEE), any(), any());
        verify(reservations, never())
                .compterChevauchements(anyLong(), eq(StatutReservation.EN_ATTENTE), any(), any());
    }

    @Test
    void salleHorsService_estRefuseeEtRienNEstEnregistre() {
        assertRefus(409, "hors service",
                () -> service.creer("prof@ensak.ma", req(30L, dansTroisJours(10), 60, null)));

        verify(reservations, never()).save(any(Reservation.class));
    }

    @Test
    void salleInconnue_404() {
        when(salles.findByIdForUpdate(99L)).thenReturn(Optional.empty());
        assertRefus(404, "introuvable",
                () -> service.creer("prof@ensak.ma", req(99L, dansTroisJours(10), 60, null)));
    }

    // =====================================================================
    //  Dates et horaires
    // =====================================================================

    @Test
    void debutDansLePasse_estRefuse400() {
        assertRefus(400, "futur",
                () -> service.creer("prof@ensak.ma", req(10L, LocalDateTime.now().minusHours(1), 60, null)));
    }

    @Test
    void debutAvant8h_estRefuse400() {
        assertRefus(400, "08:00 à 20:00",
                () -> service.creer("prof@ensak.ma", req(10L, dansTroisJours(7), 60, null)));
    }

    @Test
    void finApres20h_estRefuse400() {
        assertRefus(400, "08:00 à 20:00",
                () -> service.creer("prof@ensak.ma", req(10L, dansTroisJours(19), 90, null)));
    }

    @Test
    void dureeInferieureAuMinimum_estRefuse400() {
        assertRefus(400, "comprise entre",
                () -> service.creer("prof@ensak.ma", req(10L, dansTroisJours(10), 15, null)));
    }

    @Test
    void dureeSuperieureAuMaximum_estRefuse400() {
        assertRefus(400, "comprise entre",
                () -> service.creer("prof@ensak.ma", req(10L, dansTroisJours(8), 241, null)));
    }

    // =====================================================================
    //  Demandes d'amphithéâtre
    // =====================================================================

    @Test
    void amphiSansMotif_estRefuse400() {
        assertRefus(400, "motif",
                () -> service.creer("prof@ensak.ma", req(20L, dansTroisJours(10), 60, null)));
        assertRefus(400, "motif",
                () -> service.creer("prof@ensak.ma", req(20L, dansTroisJours(10), 60, "   ")));
    }

    @Test
    void amphiAvecMotif_resteEnAttenteEtPrevientLesAdmins() {
        ReservationResponse r = service.creer("prof@ensak.ma", req(20L, dansTroisJours(10), 60, "Conférence"));

        assertEquals(StatutReservation.EN_ATTENTE, r.statut());
        verify(notifications).demandeAmphi(any(Reservation.class));
        verify(notifications, never()).confirmation(any(Reservation.class));
    }

    @Test
    void amphiDemandeParUnAdmin_estConfirmeDirectement() {
        ReservationResponse r = service.creer("admin@ensak.ma", req(20L, dansTroisJours(10), 60, null));
        assertEquals(StatutReservation.CONFIRMEE, r.statut());
    }

    @Test
    void amphiDejaConfirmeSurLeCreneau_ladDemandeEstRefusee409() {
        when(reservations.compterChevauchements(eq(20L), eq(StatutReservation.CONFIRMEE), any(), any()))
                .thenReturn(1L);
        assertRefus(409, "Créneau déjà réservé",
                () -> service.creer("prof@ensak.ma", req(20L, dansTroisJours(10), 60, "Conférence")));
    }

    // =====================================================================
    //  Approbation / refus (admin)
    // =====================================================================

    private Reservation demandeAmphi() {
        Reservation r = reservation(200L, prof, amphiB, dansTroisJours(10), dansTroisJours(11),
                StatutReservation.EN_ATTENTE);
        when(reservations.findByIdForUpdate(200L)).thenReturn(Optional.of(r));
        return r;
    }

    @Test
    void approbationSansConflit_laDemandeDevientConfirmee() {
        Reservation r = demandeAmphi();

        ReservationResponse res = service.valider("admin@ensak.ma", 200L);

        assertEquals(StatutReservation.CONFIRMEE, res.statut());
        assertSame(admin, r.getDecideur());
        assertNotNull(r.getDateDecision());
        verify(notifications).confirmation(r);
    }

    @Test
    void approbationAvecConflit_estRefuseeEtLaDemandeResteEnAttente() {
        Reservation r = demandeAmphi();
        when(reservations.compterChevauchements(eq(20L), eq(StatutReservation.CONFIRMEE), any(), any()))
                .thenReturn(1L);

        assertRefus(409, "Conflit", () -> service.valider("admin@ensak.ma", 200L));

        assertEquals(StatutReservation.EN_ATTENTE, r.getStatut());
        verify(notifications, never()).confirmation(any(Reservation.class));
    }

    @Test
    void approbationDUneDemandeDejaTraitee_409() {
        Reservation r = demandeAmphi();
        r.setStatut(StatutReservation.CONFIRMEE);
        assertRefus(409, "déjà été traitée", () -> service.valider("admin@ensak.ma", 200L));
    }

    @Test
    void approbationDUneDemandeDontLaDateEstPassee_409() {
        Reservation r = demandeAmphi();
        r.setDateDebut(LocalDateTime.now().minusHours(1));
        r.setDateFin(LocalDateTime.now().plusHours(1));
        assertRefus(409, "passée", () -> service.valider("admin@ensak.ma", 200L));
    }

    @Test
    void refus_enregistreLeMotifEtLeDecideur() {
        Reservation r = demandeAmphi();

        ReservationResponse res = service.refuser("admin@ensak.ma", 200L, "  Amphi indisponible  ");

        assertEquals(StatutReservation.REFUSEE, res.statut());
        assertEquals("Amphi indisponible", r.getMotifRefus());
        assertSame(admin, r.getDecideur());
    }

    // =====================================================================
    //  Annulation
    // =====================================================================

    private Reservation reservationConfirmee(LocalDateTime debut, LocalDateTime fin) {
        Reservation r = reservation(100L, prof, s101, debut, fin, StatutReservation.CONFIRMEE);
        when(reservations.findByIdForUpdate(100L)).thenReturn(Optional.of(r));
        return r;
    }

    @Test
    void annulationAvantLeDebut_parLeProprietaire_ok() {
        Reservation r = reservationConfirmee(dansTroisJours(10), dansTroisJours(11));

        ReservationResponse res = service.annuler("prof@ensak.ma", 100L);

        assertEquals(StatutReservation.ANNULEE, res.statut());
        assertNotNull(r.getDateAnnulation());
        assertSame(prof, r.getAnnulePar());
        verify(notifications).annulation(eq(r), eq(prof), isNull());
    }

    @Test
    void annulationApresLeDebut_estRefusee409() {
        Reservation r = reservationConfirmee(LocalDateTime.now().minusMinutes(30),
                LocalDateTime.now().plusMinutes(30));

        assertRefus(409, "déjà commencé", () -> service.annuler("prof@ensak.ma", 100L));

        assertEquals(StatutReservation.CONFIRMEE, r.getStatut());
        verify(notifications, never()).annulation(any(Reservation.class), any(User.class), any());
    }

    @Test
    void annulationParUnAutreUtilisateur_estRefusee403() {
        Reservation r = reservationConfirmee(dansTroisJours(10), dansTroisJours(11));

        assertRefus(403, null, () -> service.annuler("etudiant@ensak.ma", 100L));

        assertEquals(StatutReservation.CONFIRMEE, r.getStatut());
    }

    @Test
    void annulationParUnAdmin_ok_etPeutIntervenirPendantLaReservation() {
        Reservation r = reservationConfirmee(LocalDateTime.now().minusMinutes(30),
                LocalDateTime.now().plusMinutes(30));

        ReservationResponse res = service.annuler("admin@ensak.ma", 100L);

        assertEquals(StatutReservation.ANNULEE, res.statut());
        assertSame(admin, r.getAnnulePar());
    }

    @Test
    void annulationParUnAdminDUneReservationTerminee_409() {
        reservationConfirmee(LocalDateTime.now().minusHours(3), LocalDateTime.now().minusHours(1));
        assertRefus(409, "terminée", () -> service.annuler("admin@ensak.ma", 100L));
    }

    @Test
    void annulerUneReservationDejaAnnulee_409() {
        Reservation r = reservationConfirmee(dansTroisJours(10), dansTroisJours(11));
        r.setStatut(StatutReservation.ANNULEE);

        assertRefus(409, "ne peut plus être annulée", () -> service.annuler("prof@ensak.ma", 100L));
    }

    @Test
    void annulerUneDemandeEnAttente_ok() {
        Reservation r = reservation(100L, prof, amphiB, dansTroisJours(10), dansTroisJours(11),
                StatutReservation.EN_ATTENTE);
        when(reservations.findByIdForUpdate(100L)).thenReturn(Optional.of(r));

        ReservationResponse res = service.annuler("prof@ensak.ma", 100L);

        assertEquals(StatutReservation.ANNULEE, res.statut());
    }

    @Test
    void annulationAdministrativeExigeLeRoleAdmin() {
        reservationConfirmee(dansTroisJours(10), dansTroisJours(11));
        assertRefus(403, null, () -> service.annulerParAdmin("etudiant@ensak.ma", 100L, "motif"));
    }

    @Test
    void annulationAdministrative_enregistreAuteurDateEtMotif() {
        Reservation r = reservationConfirmee(dansTroisJours(10), dansTroisJours(11));

        ReservationResponse res = service.annulerParAdmin("admin@ensak.ma", 100L, "  Électricité  ");

        assertEquals(StatutReservation.ANNULEE, res.statut());
        assertSame(admin, r.getAnnulePar());
        assertNotNull(r.getDateAnnulation());
        assertEquals("Électricité", r.getMotifAnnulation());
        verify(notifications).annulation(r, admin, "Électricité");
    }
}