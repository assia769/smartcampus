package ma.ensak.smartcampus.notification;

import ma.ensak.smartcampus.dto.NotificationDtos.EchecResponse;
import ma.ensak.smartcampus.dto.NotificationDtos.NombreNonLues;
import ma.ensak.smartcampus.dto.NotificationDtos.NotificationResponse;
import ma.ensak.smartcampus.service.ServiceNotification;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Notifications de l'utilisateur connecté (tous rôles) + suivi des échecs d'envoi (admin). */
@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final ServiceNotification service;

    public NotificationController(ServiceNotification service) {
        this.service = service;
    }

    @GetMapping
    public List<NotificationResponse> lister(Authentication auth) {
        return service.lister(auth.getName());
    }

    @GetMapping("/non-lues")
    public NombreNonLues nonLues(Authentication auth) {
        return new NombreNonLues(service.nonLues(auth.getName()));
    }

    @PostMapping("/{id}/lue")
    public ResponseEntity<Void> marquerLue(Authentication auth, @PathVariable Long id) {
        service.marquerLue(auth.getName(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/lues")
    public ResponseEntity<Void> toutMarquerLu(Authentication auth) {
        service.toutMarquerLu(auth.getName());
        return ResponseEntity.noContent().build();
    }

    // ----- Administrateur : envois en échec -----

    @GetMapping("/echecs")
    @PreAuthorize("hasRole('ADMIN')")
    public List<EchecResponse> echecs() {
        return service.echecs();
    }

    @PostMapping("/{id}/renvoyer")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> renvoyer(@PathVariable Long id) {
        service.renvoyer(id);
        return ResponseEntity.noContent().build();
    }
}