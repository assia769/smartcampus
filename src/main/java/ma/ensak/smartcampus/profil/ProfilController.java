package ma.ensak.smartcampus.profil;

import ma.ensak.smartcampus.profil.ProfilDtos.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/profil")
public class ProfilController {

    private final ProfilService service;

    public ProfilController(ProfilService service) {
        this.service = service;
    }

    @GetMapping
    public ProfilResponse consulter(Authentication auth) {
        return service.consulter(auth.getName());
    }

    @PutMapping
    public ProfilResponse modifier(@RequestBody UpdateProfilRequest req, Authentication auth) {
        return service.modifier(auth.getName(), req);
    }

    @PutMapping("/mot-de-passe")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changerMotDePasse(@RequestBody ChangePasswordRequest req, Authentication auth) {
        service.changerMotDePasse(auth.getName(), req);
    }
}