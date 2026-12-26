package ma.ensak.smartcampus.entity;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface HistoriqueIncidentRepository extends JpaRepository<HistoriqueIncident, Long> {
    @EntityGraph(attributePaths = {"auteur"})
    List<HistoriqueIncident> findByIncidentIdOrderByDateAscIdAsc(Long incidentId);
}
