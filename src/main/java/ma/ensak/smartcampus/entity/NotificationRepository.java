package ma.ensak.smartcampus.entity;

import jakarta.persistence.LockModeType;
import ma.ensak.smartcampus.enums.StatutEnvoi;
import ma.ensak.smartcampus.enums.TypeNotification;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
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

    // ---------- S6-C2 / S7-C3 : doublons et suivi des envois ----------

    /** Vrai si cette notification existe déjà (même destinataire, même réservation, même type). */
    boolean existsByDestinataireIdAndReservationIdAndType(Long destinataireId, Long reservationId,
                                                          TypeNotification type);

    /** Ids des notifications à envoyer par e-mail : en attente, ou en échec avec des tentatives restantes. */
    @Query("select n.id from Notification n where n.statutEnvoi in :statuts and n.tentatives < :max "
            + "and (n.dateDernierEssai is null or n.dateDernierEssai < :avant) order by n.dateCreation")
        List<Long> aExpedier(@Param("statuts") Collection<StatutEnvoi> statuts, @Param("max") int max,
                         @Param("avant") LocalDateTime avant, Pageable pageable);

    /**
     * Charge UNE notification en la verrouillant jusqu'à la fin de la transaction :
     * avec plusieurs pods, un seul envoie, les autres attendent puis voient ENVOYE.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select n from Notification n where n.id = :id")
    Optional<Notification> findByIdForUpdate(@Param("id") Long id);

    /** Vue administrateur : notifications en échec, les plus récentes d'abord. */
    @EntityGraph(attributePaths = {"destinataire"})
    List<Notification> findByStatutEnvoiOrderByDateDernierEssaiDesc(StatutEnvoi statut);
}