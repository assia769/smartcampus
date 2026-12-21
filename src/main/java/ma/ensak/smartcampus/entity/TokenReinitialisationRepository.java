package ma.ensak.smartcampus.entity;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface TokenReinitialisationRepository extends JpaRepository<TokenReinitialisation, Long> {
    Optional<TokenReinitialisation> findByTokenHash(String tokenHash);
    List<TokenReinitialisation> findByUtilisateurAndUtiliseFalse(User utilisateur);
}