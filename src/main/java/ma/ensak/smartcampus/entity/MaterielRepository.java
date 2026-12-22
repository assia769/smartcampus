package ma.ensak.smartcampus.entity;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MaterielRepository extends JpaRepository<Materiel, Long> {
    List<Materiel> findAllByOrderByDesignationAsc();
    List<Materiel> findByDesignationContainingIgnoreCaseOrderByDesignationAsc(String q);
    boolean existsByDesignationIgnoreCase(String designation);

    /** Articles ayant encore du stock (liste proposée lors d'une réservation). */
    List<Materiel> findByQuantiteDisponibleGreaterThanOrderByDesignationAsc(Integer quantite);

    /** Verrou en écriture : sérialise les décrémentations / restitutions concurrentes. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from Materiel m where m.id = :id")
    Optional<Materiel> findByIdForUpdate(@Param("id") Long id);
}