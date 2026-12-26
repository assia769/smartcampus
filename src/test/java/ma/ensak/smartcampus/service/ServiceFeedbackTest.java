package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.dto.FeedbackDtos.FeedbackListeResponse;
import ma.ensak.smartcampus.dto.FeedbackDtos.FeedbackRequest;
import ma.ensak.smartcampus.dto.FeedbackDtos.FeedbackResponse;
import ma.ensak.smartcampus.entity.Feedback;
import ma.ensak.smartcampus.entity.FeedbackRepository;
import ma.ensak.smartcampus.entity.User;
import ma.ensak.smartcampus.entity.UserRepository;
import ma.ensak.smartcampus.enums.Role;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static ma.ensak.smartcampus.service.TestData.user;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * S8-C3 : feedback. La validation « note de 1 à 5 » (@Min / @Max) est faite par Spring avant le service :
 * elle est vérifiée par scripts/tests-api.ps1 (HTTP 400). Ici : droits, auteur, moyenne et répartition.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ServiceFeedbackTest {

    @Mock FeedbackRepository repo;
    @Mock UserRepository users;

    private ServiceFeedback service;
    private User etudiant;
    private User enseignant;
    private User superviseur;
    private User admin;

    @BeforeEach
    void init() {
        service = new ServiceFeedback(repo, users);
        etudiant = user(1L, "etudiant@ensak.ma", Role.ETUDIANT);
        enseignant = user(2L, "enseignant@ensak.ma", Role.ENSEIGNANT);
        superviseur = user(3L, "superviseur@ensak.ma", Role.SUPERVISEUR);
        admin = user(4L, "admin@ensak.ma", Role.ADMIN);
        when(users.findByEmail("etudiant@ensak.ma")).thenReturn(Optional.of(etudiant));
        when(users.findByEmail("enseignant@ensak.ma")).thenReturn(Optional.of(enseignant));
        when(users.findByEmail("superviseur@ensak.ma")).thenReturn(Optional.of(superviseur));
        when(users.findByEmail("admin@ensak.ma")).thenReturn(Optional.of(admin));
        when(repo.save(any(Feedback.class))).thenAnswer(i -> i.getArgument(0));
    }

    private static Feedback feedback(User auteur, int note) {
        return new Feedback(auteur, note, "Commentaire " + note);
    }

    // =====================================================================
    //  Envoi
    // =====================================================================

    @Test
    void etudiant_enseignantEtSuperviseurPeuventEnvoyerUnFeedback() {
        for (String email : List.of("etudiant@ensak.ma", "enseignant@ensak.ma", "superviseur@ensak.ma")) {
            FeedbackResponse r = service.envoyer(email, new FeedbackRequest(4, "Très bien"));
            assertEquals(4, r.note());
            assertEquals(email, r.auteurEmail());
        }
    }

    @Test
    void lAdminNePeutPasEnvoyerDeFeedback_403() {
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.envoyer("admin@ensak.ma", new FeedbackRequest(5, "Bien")));

        assertEquals(403, ex.getStatusCode().value());
        verify(repo, never()).save(any(Feedback.class));
    }

    @Test
    void leFeedbackEstEnregistreAvecSonAuteurEtSaDate() {
        service.envoyer("etudiant@ensak.ma", new FeedbackRequest(5, "  Très bien  "));

        ArgumentCaptor<Feedback> captor = ArgumentCaptor.forClass(Feedback.class);
        verify(repo).save(captor.capture());
        Feedback f = captor.getValue();
        assertEquals(5, f.getNote());
        assertEquals("Très bien", f.getCommentaire());       // espaces retirés
        assertSame(etudiant, f.getUtilisateur());
        assertNotNull(f.getDateCreation());
    }

    @Test
    void commentaireVide_estEnregistreSansCommentaire() {
        service.envoyer("etudiant@ensak.ma", new FeedbackRequest(3, "   "));

        ArgumentCaptor<Feedback> captor = ArgumentCaptor.forClass(Feedback.class);
        verify(repo).save(captor.capture());
        assertNull(captor.getValue().getCommentaire());
    }

    @Test
    void utilisateurInconnu_401() {
        when(users.findByEmail("inconnu@ensak.ma")).thenReturn(Optional.empty());

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.envoyer("inconnu@ensak.ma", new FeedbackRequest(3, null)));

        assertEquals(401, ex.getStatusCode().value());
    }

    // =====================================================================
    //  Liste administrative : moyenne et répartition
    // =====================================================================

    @Test
    void lister_calculeLaMoyenneEtLaRepartition() {
        when(repo.findAllByOrderByDateCreationDesc()).thenReturn(List.of(
                feedback(etudiant, 5), feedback(enseignant, 4), feedback(superviseur, 4), feedback(etudiant, 1)));

        FeedbackListeResponse r = service.lister();

        assertEquals(4, r.total());
        assertEquals(3.5, r.moyenne(), 0.0001);                       // (5 + 4 + 4 + 1) / 4
        assertEquals(List.of(1L, 0L, 0L, 2L, 1L), r.repartition());   // nombre de 1, 2, 3, 4, 5
        assertEquals(4, r.items().size());
    }

    @Test
    void lister_moyenneArrondieAuDixieme() {
        when(repo.findAllByOrderByDateCreationDesc()).thenReturn(List.of(
                feedback(etudiant, 5), feedback(etudiant, 4), feedback(etudiant, 4)));

        assertEquals(4.3, service.lister().moyenne(), 0.0001);        // 13 / 3 = 4,333…
    }

    @Test
    void lister_sansFeedback_moyenneNulleEtRepartitionVide() {
        when(repo.findAllByOrderByDateCreationDesc()).thenReturn(List.of());

        FeedbackListeResponse r = service.lister();

        assertEquals(0, r.total());
        assertEquals(0.0, r.moyenne(), 0.0001);
        assertEquals(List.of(0L, 0L, 0L, 0L, 0L), r.repartition());
        assertTrue(r.items().isEmpty());
    }

    @Test
    void lister_exposeLAuteurDeChaqueFeedback() {
        when(repo.findAllByOrderByDateCreationDesc()).thenReturn(List.of(feedback(superviseur, 2)));

        FeedbackResponse item = service.lister().items().get(0);

        assertEquals("superviseur@ensak.ma", item.auteurEmail());
        assertEquals(Role.SUPERVISEUR, item.auteurRole());
    }
}