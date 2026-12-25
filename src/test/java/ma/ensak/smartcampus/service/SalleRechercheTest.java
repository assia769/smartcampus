package ma.ensak.smartcampus.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import ma.ensak.smartcampus.dto.ReservationDtos.ReservationRequest;
import ma.ensak.smartcampus.dto.SalleDtos.*;
import ma.ensak.smartcampus.entity.User;
import ma.ensak.smartcampus.entity.UserRepository;
import ma.ensak.smartcampus.enums.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** S8-B1 : gestion des salles, recherche, équipements, calendrier et propositions. */
@SpringBootTest
@Transactional
class SalleRechercheTest {

    @Autowired ServiceSalle salles;
    @Autowired ServiceReservation reservations;
    @Autowired UserRepository users;
    @PersistenceContext EntityManager em;

    static final String EMAIL = "test.salles@ensak.ma";
    final LocalDateTime lundi10h = LocalDate.now()
            .with(TemporalAdjusters.next(DayOfWeek.MONDAY)).atTime(10, 0);

    @BeforeEach
    void init() {
        users.save(new User("Test Salles", EMAIL, "hash", null, Role.ETUDIANT));
    }

    private SalleRequest requete(String nom, int capacite, EtatSalle etat) {
        return new SalleRequest(nom, "TEST", "1", capacite, TypeSalle.SALLE, etat, null);
    }

    private SalleResponse creer(String nom, int capacite, EtatSalle etat) {
        return salles.creer(requete(nom, capacite, etat));
    }

    private void reserver(Long salleId, LocalDateTime debut) {
        reservations.creer(EMAIL, new ReservationRequest(salleId, debut, 60, null, null));
    }

    @Test
    void creationModificationSuppression() {
        SalleResponse s = creer("T1", 20, null);
        assertEquals(EtatSalle.DISPONIBLE, s.etat());

        assertEquals(25, salles.modifier(s.id(), requete("T1", 25, null)).capacite());

        salles.supprimer(s.id());
        assertThrows(ResponseStatusException.class, () -> salles.obtenir(s.id()));
    }

    @Test
    void doublonEtSuppressionAvecReservationRefuses() {
        SalleResponse s = creer("T1", 20, null);
        assertThrows(ResponseStatusException.class, () -> creer("t1", 30, null));

        reserver(s.id(), lundi10h);
        assertThrows(ResponseStatusException.class, () -> salles.supprimer(s.id()));
    }

    @Test
    void filtresEtEquipements() {
        SalleResponse petite = creer("T1", 20, null);
        SalleResponse grande = creer("T2", 80, null);
        salles.ajouterEquipement(grande.id(), new EquipementRequest("Projecteur", "BON", null));
        assertThrows(ResponseStatusException.class, () ->
                salles.ajouterEquipement(grande.id(), new EquipementRequest("projecteur", "BON", null)));
        em.flush();
        em.clear();

        List<Long> parCapacite = salles.lister(null, "TEST", 50, null, null).stream()
                .map(SalleResponse::id).toList();
        assertEquals(List.of(grande.id()), parCapacite);

        List<Long> parEquipement = salles.lister(null, "TEST", null, null, "proj").stream()
                .map(SalleResponse::id).toList();
        assertEquals(List.of(grande.id()), parEquipement);

        assertEquals(1, salles.obtenir(grande.id()).equipements().size());
        assertTrue(salles.obtenir(petite.id()).equipements().isEmpty());
    }

    @Test
    void calendrierSurPlusieursCreneaux() {
        SalleResponse s = creer("T1", 20, null);
        reserver(s.id(), lundi10h);
        reserver(s.id(), lundi10h.plusDays(2));
        reserver(s.id(), lundi10h.plusDays(7)); // semaine suivante

        assertEquals(2, reservations.agendaSalle(EMAIL, s.id(), lundi10h.toLocalDate()).reservations().size());
        assertThrows(ResponseStatusException.class, () -> reserver(s.id(), lundi10h.plusMinutes(30)));
    }

    @Test
    void propositionsExcluentLesSallesHorsService() {
        SalleResponse cible = creer("T1", 500, null);
        SalleResponse libre = creer("T2", 500, null);
        SalleResponse panne = creer("T3", 500, EtatSalle.HORS_SERVICE);
        reserver(cible.id(), lundi10h);

        List<Long> ids = reservations.alternatives(cible.id(), lundi10h, 60, null, null, null)
                .alternatives().stream().map(a -> a.salle().id()).toList();

        assertTrue(ids.contains(libre.id()));
        assertFalse(ids.contains(panne.id()));
        assertFalse(ids.contains(cible.id()));
    }
}
