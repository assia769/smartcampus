package ma.ensak.smartcampus.support;

import ma.ensak.smartcampus.dto.SupportDtos.ContactResponse;
import ma.ensak.smartcampus.service.ServiceSupport;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Contact du technicien : visible par tout utilisateur connecté. */
@RestController
@RequestMapping("/api/support")
public class SupportController {

    private final ServiceSupport service;

    public SupportController(ServiceSupport service) {
        this.service = service;
    }

    @GetMapping
    public ContactResponse contact() {
        return service.contact();
    }
}