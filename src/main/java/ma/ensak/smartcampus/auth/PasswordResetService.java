package ma.ensak.smartcampus.auth;

import ma.ensak.smartcampus.entity.TokenReinitialisation;
import ma.ensak.smartcampus.entity.TokenReinitialisationRepository;
import ma.ensak.smartcampus.entity.User;
import ma.ensak.smartcampus.entity.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

@Service
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);

    private final UserRepository users;
    private final TokenReinitialisationRepository tokens;
    private final PasswordEncoder encoder;
    private final JavaMailSender mailSender;
    private final String frontendUrl;
    private final String from;
    private final long expirationMinutes;
    private final SecureRandom random = new SecureRandom();

    public PasswordResetService(UserRepository users,
                                TokenReinitialisationRepository tokens,
                                PasswordEncoder encoder,
                                JavaMailSender mailSender,
                                @Value("${app.frontend-url}") String frontendUrl,
                                @Value("${app.mail.from}") String from,
                                @Value("${app.reset.expiration-minutes:30}") long expirationMinutes) {
        this.users = users;
        this.tokens = tokens;
        this.encoder = encoder;
        this.mailSender = mailSender;
        this.frontendUrl = frontendUrl;
        this.from = from;
        this.expirationMinutes = expirationMinutes;
    }

    /** Ne révèle jamais si le compte existe : retourne toujours sans erreur. */
    @Transactional
    public void demander(String emailBrut) {
        if (emailBrut == null || emailBrut.isBlank()) return;
        Optional<User> opt = users.findByEmail(emailBrut.trim().toLowerCase()).filter(User::isActif);
        if (opt.isEmpty()) return;
        User u = opt.get();

        // un seul lien valide à la fois
        tokens.findByUtilisateurAndUtiliseFalse(u).forEach(t -> t.setUtilise(true));

        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String brut = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        tokens.save(new TokenReinitialisation(u, hash(brut),
                LocalDateTime.now().plusMinutes(expirationMinutes)));
        envoyer(u, brut);
    }

    @Transactional
    public void reinitialiser(String brut, String nouveauMotDePasse) {
        if (nouveauMotDePasse == null || nouveauMotDePasse.length() < 8)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Le mot de passe doit contenir au moins 8 caractères.");
        if (brut == null || brut.isBlank()) throw lienInvalide();

        TokenReinitialisation t = tokens.findByTokenHash(hash(brut)).orElseThrow(this::lienInvalide);
        if (Boolean.TRUE.equals(t.getUtilise()) || t.getExpiration().isBefore(LocalDateTime.now()))
            throw lienInvalide();

        User u = t.getUtilisateur();
        if (!u.isActif()) throw lienInvalide();

        u.setMotDePasseHash(encoder.encode(nouveauMotDePasse));
        users.save(u);
        t.setUtilise(true);
        tokens.save(t);
    }

    private void envoyer(User u, String tokenBrut) {
        try {
            SimpleMailMessage m = new SimpleMailMessage();
            m.setFrom(from);
            m.setTo(u.getEmail());
            m.setSubject("SmartCampus - Réinitialisation de votre mot de passe");
            m.setText("Bonjour " + u.getNom() + ",\n\n"
                    + "Pour choisir un nouveau mot de passe, ouvrez ce lien (valable "
                    + expirationMinutes + " minutes) :\n"
                    + frontendUrl + "/#/reset-password?token=" + tokenBrut + "\n\n"
                    + "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.");
            mailSender.send(m);
        } catch (Exception e) {
            // on ne révèle rien au client ; l'échec reste traçable dans les logs
            log.error("Échec d'envoi de l'e-mail de réinitialisation pour l'utilisateur {}", u.getId(), e);
        }
    }

    private static String hash(String brut) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(brut.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(d);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private ResponseStatusException lienInvalide() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Lien invalide ou expiré.");
    }
}