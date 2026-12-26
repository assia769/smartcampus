package ma.ensak.smartcampus.entity;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface IncidentRepository extends JpaRepository<Incident, Long> {
    @EntityGraph(attributePaths = {"salle", "declarant", "traitePar"})
    List<Incident> findAllByOrderByDateCreationDesc();

    boolean existsBySalleId(Long salleId);
}
