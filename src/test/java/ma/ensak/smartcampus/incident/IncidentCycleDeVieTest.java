package ma.ensak.smartcampus.incident;

import ma.ensak.smartcampus.dto.IncidentDtos.*;
import ma.ensak.smartcampus.dto.ReservationDtos.ReservationRequest;
import ma.ensak.smartcampus.dto.SalleDtos.SalleRequest;
import ma.ensak.smartcampus.entity.User;
import ma.ensak.smartcampus.entity.UserRepository;
import ma.ensak.smartcampus.enums.*;
import ma.ensak.smartcampus.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** S8-B2 : déclaration, traitement, filtres, mise hors service et droits d'accès. */
@SpringBootTest
@Transactional
class IncidentCycleDeVieTest {

    static final String ETUDIANT = "test.etudiant@ensak.ma";
    static final String ADMIN = "test.admin@ensak.ma";

    @Autowired ServiceIncident incidents;
    @Autowired ServiceSalle salles;
    @Autowired ServiceReservation reservations;
    @Autowired UserRepository users;
    @Autowired WebApplicationContext contexte;

    MockMvc mvc;
    Long salleId;

    @BeforeEach
    void init() {
        mvc = MockMvcBuilders.webAppContextSetup(contexte).apply(springSecurity()).build();
        users.save(new User("Etudiant Test", ETUDIANT, "hash", null, Role.ETUDIANT));
        users.save(new User("Admin Test", ADMIN, "hash", null, Role.ADMIN));
        salleId = salles.creer(new SalleRequest("T-INC", "TEST", "1", 30, TypeSalle.SALLE, null, null)).id();
    }

    private IncidentResponse declarer() {
        return incidents.declarer(ETUDIANT,
                new IncidentRequest(salleId, TypeIncident.ELECTRICITE, "Prise qui fume"));
    }

    @Test
    void declarationInitialementOuverte() {
        IncidentResponse i = declarer();
        assertEquals(StatutIncident.OUVERT, i.statut());
        assertEquals(ETUDIANT, i.declarantEmail());
        assertNotNull(i.dateCreation());
    }

    @Test
    void cycleCompletEnregistreDansLHistorique() {
        Long id = declarer().id();
        incidents.changerStatut(ADMIN, id, StatutIncident.EN_COURS);
        IncidentResponse fin = incidents.changerStatut(ADMIN, id, StatutIncident.RESOLU);

        assertEquals("Admin Test", fin.traiteParNom());
        assertNotNull(fin.dateResolution());
        assertEquals(List.of(StatutIncident.OUVERT, StatutIncident.EN_COURS, StatutIncident.RESOLU),
                incidents.detail(id).historique().stream().map(EvenementResponse::statut).toList());
    }

    @Test
    void transitionsInterditesRefusees() {
        Long id = declarer().id();
        assertThrows(ResponseStatusException.class,
                () -> incidents.changerStatut(ADMIN, id, StatutIncident.RESOLU));
        incidents.changerStatut(ADMIN, id, StatutIncident.EN_COURS);
        assertThrows(ResponseStatusException.class,
                () -> incidents.changerStatut(ADMIN, id, StatutIncident.OUVERT));
    }

    @Test
    void filtres() {
        declarer();
        LocalDate jour = LocalDate.now();
        assertEquals(1, incidents.lister(salleId, TypeIncident.ELECTRICITE, StatutIncident.OUVERT, jour, jour).size());
        assertTrue(incidents.lister(salleId, TypeIncident.PLOMBERIE, null, null, null).isEmpty());
        assertTrue(incidents.lister(salleId, null, StatutIncident.RESOLU, null, null).isEmpty());
        assertTrue(incidents.lister(salleId, null, null, jour.plusDays(1), null).isEmpty());
    }

    @Test
    void salleHorsServiceNonReservable() {
        LocalDateTime demain = LocalDate.now().plusDays(1).atTime(10, 0);
        reservations.creer(ETUDIANT, new ReservationRequest(salleId, demain, 60, null, null));

        HorsServiceResponse r = incidents.mettreHorsService(ADMIN, declarer().id());

        assertEquals(EtatSalle.HORS_SERVICE, r.incident().etatSalle());
        assertEquals(1, r.reservationsAVenir());
        assertThrows(ResponseStatusException.class, () -> reservations.creer(ETUDIANT,
                new ReservationRequest(salleId, demain.plusHours(3), 60, null, null)));
        assertThrows(ResponseStatusException.class, () -> salles.supprimer(salleId));
    }

    @Test
    void droitsEtChampsObligatoires() throws Exception {
        String corps = "{\"salleId\":" + salleId + ",\"type\":\"AUTRE\",\"description\":\"Porte bloquée\"}";

        mvc.perform(post("/api/incidents").contentType(MediaType.APPLICATION_JSON).content(corps))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/incidents").with(user(ETUDIANT).roles("ETUDIANT"))
                        .contentType(MediaType.APPLICATION_JSON).content(corps))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/incidents").with(user(ETUDIANT).roles("ETUDIANT"))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/incidents").with(user(ETUDIANT).roles("ETUDIANT")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/incidents").with(user(ADMIN).roles("ADMIN")))
                .andExpect(status().isOk());
    }
}
