package ma.ensak.smartcampus.incident;

import jakarta.validation.Valid;
import ma.ensak.smartcampus.dto.IncidentDtos.*;
import ma.ensak.smartcampus.enums.StatutIncident;
import ma.ensak.smartcampus.enums.TypeIncident;
import ma.ensak.smartcampus.service.ServiceIncident;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/incidents")
public class IncidentController {

    private final ServiceIncident service;

    public IncidentController(ServiceIncident service) {
        this.service = service;
    }

    /** Tout utilisateur connecté. L'auteur vient du jeton, jamais du corps de la requête. */
    @PostMapping
    public ResponseEntity<IncidentResponse> declarer(Authentication auth, @Valid @RequestBody IncidentRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.declarer(auth.getName(), req));
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<IncidentResponse> lister(
            @RequestParam(required = false) Long salleId,
            @RequestParam(required = false) TypeIncident type,
            @RequestParam(required = false) StatutIncident statut,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate du,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate au) {
        return service.lister(salleId, type, statut, du, au);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public IncidentDetailResponse detail(@PathVariable Long id) {
        return service.detail(id);
    }

    @PutMapping("/{id}/statut")
    @PreAuthorize("hasRole('ADMIN')")
    public IncidentResponse changerStatut(Authentication auth, @PathVariable Long id,
                                          @Valid @RequestBody StatutIncidentRequest req) {
        return service.changerStatut(auth.getName(), id, req.statut());
    }

    @PostMapping("/{id}/hors-service")
    @PreAuthorize("hasRole('ADMIN')")
    public HorsServiceResponse horsService(Authentication auth, @PathVariable Long id) {
        return service.mettreHorsService(auth.getName(), id);
    }
}
