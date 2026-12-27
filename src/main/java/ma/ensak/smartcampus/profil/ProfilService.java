package ma.ensak.smartcampus.profil;

import ma.ensak.smartcampus.entity.User;
import ma.ensak.smartcampus.entity.UserRepository;
import ma.ensak.smartcampus.profil.ProfilDtos.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ProfilService {

    private final UserRepository repo;
    private final PasswordEncoder encoder;

    public ProfilService(UserRepository repo, PasswordEncoder encoder) {
        this.repo = repo;
        this.encoder = encoder;
    }

    public ProfilResponse consulter(String emailConnecte) {
        return ProfilResponse.from(utilisateur(emailConnecte));
    }

    public ProfilResponse modifier(String emailConnecte, UpdateProfilRequest r) {
        User u = utilisateur(emailConnecte);
        String nom = r.nom() == null ? "" : r.nom().trim();
        if (nom.isEmpty()) throw erreur(HttpStatus.BAD_REQUEST, "Le nom est obligatoire.");
        String tel = (r.telephone() == null || r.telephone().isBlank()) ? null : r.telephone().trim();
        if (tel != null && tel.length() > 20)
            throw erreur(HttpStatus.BAD_REQUEST, "Le téléphone ne doit pas dépasser 20 caractères.");
        u.setNom(nom);
        u.setTelephone(tel);
        return ProfilResponse.from(repo.save(u));
    }

    public void changerMotDePasse(String emailConnecte, ChangePasswordRequest r) {
        User u = utilisateur(emailConnecte);
        if (r.motDePasseActuel() == null || !encoder.matches(r.motDePasseActuel(), u.getMotDePasseHash()))
            throw erreur(HttpStatus.BAD_REQUEST, "Le mot de passe actuel est incorrect.");
        if (r.nouveauMotDePasse() == null || r.nouveauMotDePasse().length() < 8)
            throw erreur(HttpStatus.BAD_REQUEST, "Le nouveau mot de passe doit contenir au moins 8 caractères.");
        if (r.nouveauMotDePasse().equals(r.motDePasseActuel()))
            throw erreur(HttpStatus.BAD_REQUEST, "Le nouveau mot de passe doit être différent de l'ancien.");
        u.setMotDePasseHash(encoder.encode(r.nouveauMotDePasse()));
        repo.save(u);
    }

    private User utilisateur(String email) {
        return repo.findByEmail(email)
                .orElseThrow(() -> erreur(HttpStatus.NOT_FOUND, "Utilisateur introuvable."));
    }

    private ResponseStatusException erreur(HttpStatus status, String message) {
        return new ResponseStatusException(status, message);
    }
}