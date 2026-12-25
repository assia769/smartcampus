package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.dto.FeedbackDtos.*;
import ma.ensak.smartcampus.entity.Feedback;
import ma.ensak.smartcampus.entity.FeedbackRepository;
import ma.ensak.smartcampus.entity.User;
import ma.ensak.smartcampus.entity.UserRepository;
import ma.ensak.smartcampus.enums.Role;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;

@Service
public class ServiceFeedback {

    private final FeedbackRepository repo;
    private final UserRepository users;

    public ServiceFeedback(FeedbackRepository repo, UserRepository users) {
        this.repo = repo;
        this.users = users;
    }

    /** Étudiant, enseignant et superviseur peuvent envoyer un feedback ; l'administrateur non. */
    @Transactional
    public FeedbackResponse envoyer(String email, FeedbackRequest req) {
        User u = users.findByEmail(email).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur introuvable"));
        if (u.getRole() == Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé");
        }
        String commentaire = req.commentaire() == null || req.commentaire().isBlank() ? null : req.commentaire().trim();
        return FeedbackResponse.from(repo.save(new Feedback(u, req.note(), commentaire)));
    }

    /** Liste globale (admin) avec la moyenne et la répartition des notes. */
    @Transactional(readOnly = true)
    public FeedbackListeResponse lister() {
        List<Feedback> liste = repo.findAllByOrderByDateCreationDesc();
        long[] repartition = new long[5];
        double somme = 0;
        for (Feedback f : liste) {
            repartition[f.getNote() - 1]++;
            somme += f.getNote();
        }
        double moyenne = liste.isEmpty() ? 0 : Math.round(somme / liste.size() * 10) / 10.0;
        List<Long> rep = new ArrayList<>();
        for (long c : repartition) rep.add(c);
        return new FeedbackListeResponse(moyenne, liste.size(), rep,
                liste.stream().map(FeedbackResponse::from).toList());
    }
}