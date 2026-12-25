package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.dto.SupportDtos.ContactResponse;
import ma.ensak.smartcampus.entity.ContactSupport;
import ma.ensak.smartcampus.entity.ContactSupportRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ServiceSupport {

    private final ContactSupportRepository repo;

    public ServiceSupport(ContactSupportRepository repo) {
        this.repo = repo;
    }

    /** Le technicien est unique : la première (et seule) ligne de la table. */
    @Transactional(readOnly = true)
    public ContactResponse contact() {
        ContactSupport c = repo.findFirstByOrderByIdAsc().orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Aucun technicien n'est configuré"));
        return new ContactResponse(c.getNomTechnicien(), c.getTelephone());
    }
}