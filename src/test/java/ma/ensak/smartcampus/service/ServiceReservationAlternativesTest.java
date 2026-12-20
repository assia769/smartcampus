package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.dto.ReservationDtos.AlternativeResponse;
import ma.ensak.smartcampus.dto.ReservationDtos.AlternativesResponse;
import ma.ensak.smartcampus.entity.EquipementSalle;
import ma.ensak.smartcampus.entity.MaterielRepository;
import ma.ensak.smartcampus.entity.ReservationRepository;
import ma.ensak.smartcampus.entity.Salle;
import ma.ensak.smartcampus.entity.SalleRepository;
import ma.ensak.smartcampus.entity.UserRepository;
import ma.ensak.smartcampus.enums.EtatSalle;
import ma.ensak.smartcampus.enums.StatutReservation;
import ma.ensak.smartcampus.enums.TypeSalle;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/** Critères d'acceptation S5-B2 : libres sur tout le créneau, capacité et équipements respectés, hors service exclues. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ServiceReservationAlternativesTest {

    // Valeur quelconque de l'enum : le test ne dépend pas des noms de types de votre projet
    private static final TypeSalle TYPE = TypeSalle.values()[0];

    @Mock ReservationRepository reservations;
    @Mock SalleRepository salles;
    @Mock UserRepository users;
    @Mock MaterielRepository materiels;          // S5-C3
    @Mock ServiceNotification notifications;     // S5-A2

    ServiceReservation service;
    LocalDateTime debut;
    LocalDateTime fin;

    @BeforeEach
    void init() {
        service = new ServiceReservation(reservations, salles, users, materiels, notifications, 240);
        debut = LocalDateTime.now().plusDays(1).withHour(10).withMinute(0).withSecond(0).withNano(0);
        fin = debut.plusHours(2);
        when(reservations.sallesOccupees(any(), any(), any())).thenReturn(List.of());
        when(reservations.compterChevauchements(any(), any(), any(), any())).thenReturn(0L);
    }

    private static Salle salle(long id, String nom, String batiment, int capacite, EtatSalle etat, String... equipements) {
        Salle s = new Salle();
        s.setId(id);
        s.setNom(nom);
        s.setBatiment(batiment);
        s.setCapacite(capacite);
        s.setType(TYPE);
        s.setEtat(etat);
        for (String e : equipements) {
            s.getEquipements().add(new EquipementSalle(e, "BON", null, s));
        }
        return s;
    }

    private void catalogue(Salle... toutes) {
        when(salles.findAllByOrderByBatimentAscNomAsc()).thenReturn(List.of(toutes));
        for (Salle s : toutes) when(salles.findById(s.getId())).thenReturn(Optional.of(s));
    }

    private List<Long> ids(AlternativesResponse r) {
        return r.alternatives().stream().map(a -> a.salle().id()).toList();
    }

    @Test
    void exclutLesSallesOccupeesSurLeCreneau() {
        Salle cible = salle(1, "A101", "A", 30, EtatSalle.DISPONIBLE);
        Salle prise = salle(2, "A102", "A", 30, EtatSalle.DISPONIBLE);
        Salle libre = salle(3, "A103", "A", 30, EtatSalle.DISPONIBLE);
        catalogue(cible, prise, libre);
        when(reservations.compterChevauchements(1L, StatutReservation.CONFIRMEE, debut, fin)).thenReturn(1L);
        when(reservations.sallesOccupees(StatutReservation.CONFIRMEE, debut, fin)).thenReturn(List.of(1L, 2L));

        AlternativesResponse r = service.alternatives(1L, debut, 120, null, null, null);

        assertTrue(r.salleOccupee());
        assertEquals(List.of(3L), ids(r));
    }

    @Test
    void exclutLesSallesHorsService() {
        Salle cible = salle(1, "A101", "A", 30, EtatSalle.DISPONIBLE);
        Salle hs = salle(2, "A102", "A", 30, EtatSalle.HORS_SERVICE);
        Salle ok = salle(3, "A103", "A", 30, EtatSalle.DISPONIBLE);
        catalogue(cible, hs, ok);

        assertEquals(List.of(3L), ids(service.alternatives(1L, debut, 120, null, null, null)));
    }

    @Test
    void respecteLaCapaciteDemandee() {
        Salle cible = salle(1, "A101", "A", 30, EtatSalle.DISPONIBLE);
        Salle petite = salle(2, "A102", "A", 10, EtatSalle.DISPONIBLE);
        Salle grande = salle(3, "A103", "A", 40, EtatSalle.DISPONIBLE);
        catalogue(cible, petite, grande);

        // capacité non précisée : on reprend celle de la salle demandée (30)
        assertEquals(List.of(3L), ids(service.alternatives(1L, debut, 120, null, null, null)));

        // capacité précisée : 8 places suffisent, la petite salle devient acceptable
        AlternativesResponse r = service.alternatives(1L, debut, 120, 8, null, null);
        assertTrue(ids(r).containsAll(List.of(2L, 3L)));
        assertEquals(8, r.capaciteDemandee());
    }

    @Test
    void exigeTousLesEquipementsDemandes() {
        Salle cible = salle(1, "A101", "A", 30, EtatSalle.DISPONIBLE, "Projecteur");
        Salle complete = salle(2, "A102", "A", 30, EtatSalle.DISPONIBLE, "Projecteur", "Climatisation");
        Salle partielle = salle(3, "A103", "A", 30, EtatSalle.DISPONIBLE, "Projecteur");
        catalogue(cible, complete, partielle);

        AlternativesResponse r = service.alternatives(1L, debut, 120, null, null, List.of("projecteur", " CLIMATISATION "));

        assertEquals(List.of(2L), ids(r)); // insensible à la casse et aux espaces
    }

    @Test
    void ignoreUnEquipementDefectueux() {
        Salle cible = salle(1, "A101", "A", 30, EtatSalle.DISPONIBLE);
        Salle panne = salle(2, "A102", "A", 30, EtatSalle.DISPONIBLE, "Projecteur");
        panne.getEquipements().get(0).setEtat("DEFECTUEUX");
        Salle bon = salle(3, "A103", "A", 30, EtatSalle.DISPONIBLE, "Projecteur");
        catalogue(cible, panne, bon);

        assertEquals(List.of(3L), ids(service.alternatives(1L, debut, 120, null, null, List.of("Projecteur"))));
    }

    @Test
    void neProposeJamaisLaSalleDemandeeEtTrieMemeBatimentDabord() {
        Salle cible = salle(1, "A101", "A", 30, EtatSalle.DISPONIBLE);
        Salle autreBat = salle(2, "B201", "B", 30, EtatSalle.DISPONIBLE);
        Salle memeBat = salle(3, "A103", "A", 45, EtatSalle.DISPONIBLE);
        catalogue(cible, autreBat, memeBat);

        AlternativesResponse r = service.alternatives(1L, debut, 120, null, null, null);

        assertEquals(List.of(3L, 2L), ids(r));
        AlternativeResponse premiere = r.alternatives().get(0);
        assertTrue(premiere.memeBatiment());
        assertEquals(15, premiere.placesEnPlus());
    }

    @Test
    void creneauDansLePasseEstRefuse() {
        catalogue(salle(1, "A101", "A", 30, EtatSalle.DISPONIBLE));
        LocalDateTime passe = LocalDateTime.now().minusHours(1);

        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> service.alternatives(1L, passe, 60, null, null, null));
    }
}