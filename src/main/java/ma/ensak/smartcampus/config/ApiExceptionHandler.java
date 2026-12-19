package ma.ensak.smartcampus.config;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Toutes les erreurs de l'API ont la même forme : {"status": 400, "message": "..."}.
 * Sans ce gestionnaire, Spring Boot masque le message et le frontend ne reçoit que « Bad Request ».
 * Si votre projet a déjà un @RestControllerAdvice, fusionnez ces deux méthodes dedans.
 */
@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, Object>> statut(ResponseStatusException ex) {
        String message = ex.getReason() != null ? ex.getReason() : "Une erreur est survenue";
        return reponse(ex.getStatusCode().value(), message);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> validation(MethodArgumentNotValidException ex) {
        String message = ex.getBindingResult().getFieldErrors().stream()
                .map(FieldError::getDefaultMessage)
                .distinct()
                .collect(Collectors.joining(" ; "));
        return reponse(HttpStatus.BAD_REQUEST.value(), message.isBlank() ? "Données invalides" : message);
    }

    private static ResponseEntity<Map<String, Object>> reponse(int status, String message) {
        Map<String, Object> corps = new LinkedHashMap<>();
        corps.put("status", status);
        corps.put("message", message);
        return ResponseEntity.status(status).body(corps);
    }
}