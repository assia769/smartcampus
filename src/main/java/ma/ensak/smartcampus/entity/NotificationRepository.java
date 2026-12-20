package ma.ensak.smartcampus.entity;

import ma.ensak.smartcampus.enums.TypeNotification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findTop50ByDestinataireIdAndTypeInOrderByDateCreationDesc(
            Long destinataireId, Collection<TypeNotification> types);

    long countByDestinataireIdAndLueFalseAndTypeIn(Long destinataireId, Collection<TypeNotification> types);

    Optional<Notification> findByIdAndDestinataireId(Long id, Long destinataireId);

    @Modifying(clearAutomatically = true)
    @Query("update Notification n set n.lue = true where n.destinataire.id = :uid and n.lue = false")
    int marquerToutesLues(@Param("uid") Long uid);
}