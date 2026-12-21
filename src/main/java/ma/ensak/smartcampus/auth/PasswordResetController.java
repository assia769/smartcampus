package ma.ensak.smartcampus.auth;

import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class PasswordResetController {

    record ForgotRequest(String email) {}
    record ResetRequest(String token, String motDePasse) {}

    private final PasswordResetService service;

    public PasswordResetController(PasswordResetService service) {
        this.service = service;
    }

    @PostMapping("/forgot-password")
    public Map<String, String> forgot(@RequestBody ForgotRequest req) {
        service.demander(req.email());
        return Map.of("message",
                "Si un compte existe pour cette adresse, un lien de réinitialisation vient d'être envoyé.");
    }

    @PostMapping("/reset-password")
    public Map<String, String> reset(@RequestBody ResetRequest req) {
        service.reinitialiser(req.token(), req.motDePasse());
        return Map.of("message", "Mot de passe modifié. Vous pouvez vous connecter.");
    }
}