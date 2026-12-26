package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.dto.ReservationDtos.LigneMaterielRequest;
import ma.ensak.smartcampus.dto.ReservationDtos.ReservationRequest;
import ma.ensak.smartcampus.dto.ReservationDtos.ReservationResponse;
import ma.ensak.smartcampus.entity.LigneMaterielReservation;
import ma.ensak.smartcampus.entity.Materiel;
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
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static ma.ensak.smartcampus.service.TestData.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * S8-C2 : le stock reste cohérent malgré les demandes, confirmations et annulations.
 *
 * Règle testée (celle du code actuel) :
 *  - salle normale (CONFIRMEE tout de suite) : matériel décrémenté à la création ;
 *  - amphi (EN_ATTENTE) : quantité contrôlée à la demande, décrémentée seulement à la validation admin ;
 *  - annulation d'une réservation CONFIRMEE : quantités restituées (jamais au-delà du total) ;
 *  - refus ou annulation d'une demande EN_ATTENTE : rien à restituer.
 * Les demandes concurrentes (verrous en base) sont testées par scripts/tests-api.ps1.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ServiceReservationStockTest {

    @Mock ReservationRepository reservations;
    @Mock SalleRepository salles;
    @Mock UserRepository users;
    @Mock MaterielRepository materiels;
    @Mock ServiceNotification notifications;

    private ServiceReservation service;
    private User prof;
    private User admin;
    private Salle s101;
    private Salle amphiB;
    private Materiel micro;      // 10 en stock, bon état
    private Materiel camera;     // défectueux

    @BeforeEach
    void init() {
        service = new ServiceReservation(reservations, salles, users, materiels, notifications, 240);

        prof = user(1L, "prof@ensak.ma", Role.ENSEIGNANT);
        admin = user(3L, "admin@ensak.ma", Role.ADMIN);
        s101 = salle(10L, "Salle 101", TypeSalle.SALLE, EtatSalle.DISPONIBLE);
        amphiB = salle(20L, "Amphi B", TypeSalle.AMPHITHEATRE, EtatSalle.DISPONIBLE);
        micro = materiel(1L, "Microphone sans fil", 10, 10, "BON");
        camera = materiel(2L, "Caméra HD", 10, 10, "DEFECTUEUX");

        when(users.findByEmail("prof@ensak.ma")).thenReturn(Optional.of(prof));
        when(users.findByEmail("admin@ensak.ma")).thenReturn(Optional.of(admin));
        when(salles.findByIdForUpdate(10L)).thenReturn(Optional.of(s101));
        when(salles.findByIdForUpdate(20L)).thenReturn(Optional.of(amphiB));
        when(materiels.findByIdForUpdate(1L)).thenReturn(Optional.of(micro));
        when(materiels.findByIdForUpdate(2L)).thenReturn(Optional.of(camera));
        when(materiels.findByIdForUpdate(99L)).thenReturn(Optional.empty());

        when(reservations.compterChevauchements(anyLong(), any(), any(), any())).thenReturn(0L);
        when(reservations.save(any(Reservation.class))).thenAnswer(i -> i.getArgument(0));
    }

    /** ADAPTE ICI si ReservationRequest / LigneMaterielRequest ont un autre ordre de champs. */
    private ReservationRequest req(Long salleId, String motif, LigneMaterielRequest... lignes) {
        return new ReservationRequest(salleId, dansTroisJours(10), 60, motif, List.of(lignes));
    }

    private static LigneMaterielRequest ligne(Long materielId, int quantite) {
        return new LigneMaterielRequest(materielId, quantite);
    }

    private void assertRefus(int statut, String fragment, Executable action) {
        ResponseStatusException ex = assertThrows(ResponseStatusException.class, action);
        assertEquals(statut, ex.getStatusCode().value(), "Message reçu : " + ex.getReason());
        if (fragment != null) {
            assertTrue(ex.getReason() != null && ex.getReason().contains(fragment),
                    "Message attendu contenant « " + fragment + " », reçu : " + ex.getReason());
        }
    }

    /** Invariant du ticket : « le stock ne devient jamais négatif » (ni supérieur au total). */
    private void assertStockCoherent(Materiel m) {
        assertTrue(m.getQuantiteDisponible() >= 0, "Stock négatif : " + m.getQuantiteDisponible());
        assertTrue(m.getQuantiteDisponible() <= m.getQuantiteTotale(),
                "Disponible (" + m.getQuantiteDisponible() + ") > total (" + m.getQuantiteTotale() + ")");
    }

    // =====================================================================
    //  Quantité suffisante / insuffisante
    // =====================================================================

    @Test
    void quantiteSuffisante_creeLaLigneEtDecrementeLeStock() {
        ReservationResponse res = service.creer("prof@ensak.ma", req(10L, null, ligne(1L, 3)));

        assertEquals(StatutReservation.CONFIRMEE, res.statut());
        assertEquals(7, micro.getQuantiteDisponible());
        assertEquals(10, micro.getQuantiteTotale());

        ArgumentCaptor<Reservation> captor = ArgumentCaptor.forClass(Reservation.class);
        verify(reservations).save(captor.capture());
        Reservation saved = captor.getValue();
        assertEquals(1, saved.getLignesMateriel().size());
        LigneMaterielReservation l = saved.getLignesMateriel().get(0);
        assertEquals(3, l.getQuantite());
        assertSame(micro, l.getMateriel());       // chaque ligne est liée à un article…
        assertSame(saved, l.getReservation());    // …et à une réservation
        assertStockCoherent(micro);
    }

    @Test
    void quantiteEgaleAuDisponible_leStockTombeAZeroSansDevenirNegatif() {
        service.creer("prof@ensak.ma", req(10L, null, ligne(1L, 10)));

        assertEquals(0, micro.getQuantiteDisponible());
        assertStockCoherent(micro);
    }

    @Test
    void quantiteInsuffisante_estRefuseeEtLeStockNEstPasModifie() {
        assertRefus(409, "Stock insuffisant",
                () -> service.creer("prof@ensak.ma", req(10L, null, ligne(1L, 11))));

        assertEquals(10, micro.getQuantiteDisponible());
        verify(reservations, never()).save(any(Reservation.class));
    }

    @Test
    void materielDefectueux_neSePeutPasReserver() {
        assertRefus(409, "défectueux",
                () -> service.creer("prof@ensak.ma", req(10L, null, ligne(2L, 1))));

        assertEquals(10, camera.getQuantiteDisponible());
    }

    @Test
    void materielInconnu_404() {
        assertRefus(404, "introuvable",
                () -> service.creer("prof@ensak.ma", req(10L, null, ligne(99L, 1))));
    }

    @Test
    void memeArticleDemandeDeuxFois_lesQuantitesSontAditionnees() {
        service.creer("prof@ensak.ma", req(10L, null, ligne(1L, 4), ligne(1L, 5)));

        assertEquals(1, micro.getQuantiteDisponible());   // 10 - (4 + 5)
        assertStockCoherent(micro);
    }

    @Test
    void memeArticleDemandeDeuxFois_laSommeNePeutPasDepasserLeStock() {
        assertRefus(409, "Stock insuffisant",
                () -> service.creer("prof@ensak.ma", req(10L, null, ligne(1L, 6), ligne(1L, 6))));

        assertEquals(10, micro.getQuantiteDisponible());
    }

    @Test
    void reservationSansMateriel_neTouchePasAuStock() {
        service.creer("prof@ensak.ma",
                new ReservationRequest(10L, dansTroisJours(10), 60, null, null));   // ADAPTE si besoin

        assertEquals(10, micro.getQuantiteDisponible());
    }

    // =====================================================================
    //  Amphithéâtre : contrôle à la demande, décrémentation à la validation
    // =====================================================================

    @Test
    void amphiEnAttente_neDecrementePasLeStock() {
        ReservationResponse res = service.creer("prof@ensak.ma", req(20L, "Conférence", ligne(1L, 4)));

        assertEquals(StatutReservation.EN_ATTENTE, res.statut());
        assertEquals(10, micro.getQuantiteDisponible());
    }

    @Test
    void amphiEnAttente_laQuantiteEstQuandMemeControleeDesLaDemande() {
        assertRefus(409, "Stock insuffisant",
                () -> service.creer("prof@ensak.ma", req(20L, "Conférence", ligne(1L, 11))));
    }

    private Reservation demandeAmphiAvecMateriel(int quantite) {
        Reservation r = reservation(200L, prof, amphiB, dansTroisJours(10), dansTroisJours(11),
                StatutReservation.EN_ATTENTE);
        avecMateriel(r, micro, quantite);
        when(reservations.findByIdForUpdate(200L)).thenReturn(Optional.of(r));
        return r;
    }

    @Test
    void validationDeLAmphi_decrementeLeStock() {
        demandeAmphiAvecMateriel(4);

        ReservationResponse res = service.valider("admin@ensak.ma", 200L);

        assertEquals(StatutReservation.CONFIRMEE, res.statut());
        assertEquals(6, micro.getQuantiteDisponible());
        assertStockCoherent(micro);
    }

    @Test
    void validationDeLAmphi_stockDevenuInsuffisantEntreTemps_409_etDemandeInchangee() {
        Reservation r = demandeAmphiAvecMateriel(4);
        micro.setQuantiteDisponible(2);   // d'autres réservations ont consommé le stock

        assertRefus(409, "Stock insuffisant", () -> service.valider("admin@ensak.ma", 200L));

        assertEquals(StatutReservation.EN_ATTENTE, r.getStatut());
        assertEquals(2, micro.getQuantiteDisponible());
        assertStockCoherent(micro);
    }

    @Test
    void refusDeLAmphi_neTouchePasAuStock() {
        demandeAmphiAvecMateriel(4);

        service.refuser("admin@ensak.ma", 200L, "Indisponible");

        assertEquals(10, micro.getQuantiteDisponible());
    }

    @Test
    void annulationDUneDemandeEnAttente_neRestitueRien() {
        micro = materiel(1L, "Microphone sans fil", 20, 10, "BON");   // total 20, dispo 10 : on voit toute restitution
        when(materiels.findByIdForUpdate(1L)).thenReturn(Optional.of(micro));
        Reservation r = demandeAmphiAvecMateriel(4);

        service.annuler("prof@ensak.ma", 200L);

        assertEquals(StatutReservation.ANNULEE, r.getStatut());
        assertEquals(10, micro.getQuantiteDisponible());   // jamais décrémenté, donc jamais restitué
    }

    // =====================================================================
    //  Restitution à l'annulation
    // =====================================================================

    private Reservation reservationConfirmeeAvecMateriel(int quantite) {
        Reservation r = reservation(100L, prof, s101, dansTroisJours(10), dansTroisJours(11),
                StatutReservation.CONFIRMEE);
        avecMateriel(r, micro, quantite);
        when(reservations.findByIdForUpdate(100L)).thenReturn(Optional.of(r));
        return r;
    }

    @Test
    void annulationDUneReservationConfirmee_restitueLeStock() {
        micro.setQuantiteDisponible(7);   // 3 unités réservées
        reservationConfirmeeAvecMateriel(3);

        service.annuler("prof@ensak.ma", 100L);

        assertEquals(10, micro.getQuantiteDisponible());
        assertStockCoherent(micro);
    }

    @Test
    void annulationParUnAdmin_restitueAussiLeStock() {
        micro.setQuantiteDisponible(7);
        reservationConfirmeeAvecMateriel(3);

        service.annulerParAdmin("admin@ensak.ma", 100L, "Maintenance");

        assertEquals(10, micro.getQuantiteDisponible());
    }

    @Test
    void laRestitutionNeDepasseJamaisLaQuantiteTotale() {
        micro.setQuantiteDisponible(9);   // incohérence volontaire : 5 à restituer mais 1 seul manque
        reservationConfirmeeAvecMateriel(5);

        service.annuler("prof@ensak.ma", 100L);

        assertEquals(10, micro.getQuantiteDisponible());
        assertStockCoherent(micro);
    }

    @Test
    void annulerDeuxFois_neRestitueQuUneSeuleFois() {
        micro.setQuantiteDisponible(7);
        reservationConfirmeeAvecMateriel(3);

        service.annuler("prof@ensak.ma", 100L);
        assertEquals(10, micro.getQuantiteDisponible());

        assertRefus(409, "ne peut plus être annulée", () -> service.annuler("prof@ensak.ma", 100L));
        assertEquals(10, micro.getQuantiteDisponible());   // pas de double restitution
    }

    @Test
    void cycleComplet_reserverPuisAnnuler_remetLeStockALOrigine() {
        service.creer("prof@ensak.ma", req(10L, null, ligne(1L, 4)));
        assertEquals(6, micro.getQuantiteDisponible());

        ArgumentCaptor<Reservation> captor = ArgumentCaptor.forClass(Reservation.class);
        verify(reservations).save(captor.capture());
        Reservation creee = captor.getValue();
        creee.setId(100L);
        when(reservations.findByIdForUpdate(100L)).thenReturn(Optional.of(creee));

        service.annuler("prof@ensak.ma", 100L);

        assertEquals(10, micro.getQuantiteDisponible());
        assertStockCoherent(micro);
    }

    @Test
    void annulationAdminApresLeDebutMaisAvantLaFin_restitueLeStock() {
        micro.setQuantiteDisponible(7);
        Reservation r = reservationConfirmeeAvecMateriel(3);
        r.setDateDebut(LocalDateTime.now().minusMinutes(20));
        r.setDateFin(LocalDateTime.now().plusMinutes(40));

        service.annulerParAdmin("admin@ensak.ma", 100L, "Panne électrique");

        assertEquals(10, micro.getQuantiteDisponible());
    }
}