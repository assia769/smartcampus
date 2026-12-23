package ma.ensak.smartcampus.config;

import ma.ensak.smartcampus.entity.ContactSupport;
import ma.ensak.smartcampus.entity.ContactSupportRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

/** Synchronise le technicien unique avec la configuration (app.support.*) à chaque démarrage. */
@Component
public class SupportSeeder implements CommandLineRunner {

    private final ContactSupportRepository repo;
    private final String nom;
    private final String telephone;

    public SupportSeeder(ContactSupportRepository repo,
                         @Value("${app.support.technicien-nom:Technicien SmartCampus}") String nom,
                         @Value("${app.support.technicien-telephone:+212 600 000 000}") String telephone) {
        this.repo = repo;
        this.nom = nom;
        this.telephone = telephone;
    }

    @Override
    public void run(String... args) {
        ContactSupport c = repo.findFirstByOrderByIdAsc().orElseGet(() -> new ContactSupport(nom, telephone));
        c.setNomTechnicien(nom);
        c.setTelephone(telephone);
        repo.save(c);
    }
}