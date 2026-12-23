package ma.ensak.smartcampus.feedback;

import jakarta.validation.Valid;
import ma.ensak.smartcampus.dto.FeedbackDtos.*;
import ma.ensak.smartcampus.service.ServiceFeedback;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/feedbacks")
public class FeedbackController {

    private final ServiceFeedback service;

    public FeedbackController(ServiceFeedback service) {
        this.service = service;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ETUDIANT','ENSEIGNANT','SUPERVISEUR')")
    public ResponseEntity<FeedbackResponse> envoyer(Authentication auth, @Valid @RequestBody FeedbackRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.envoyer(auth.getName(), req));
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public FeedbackListeResponse lister() {
        return service.lister();
    }
}