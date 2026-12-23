package ma.ensak.smartcampus.entity;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ContactSupportRepository extends JpaRepository<ContactSupport, Long> {
    Optional<ContactSupport> findFirstByOrderByIdAsc();
}