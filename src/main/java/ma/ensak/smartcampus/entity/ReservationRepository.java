package ma.ensak.smartcampus.entity;

import jakarta.persistence.LockModeType;
import ma.ensak.smartcampus.enums.Role;
import ma.ensak.smartcampus.enums.StatutReservation;
import ma.ensak.smartcampus.enums.TypeNotification;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ReservationRepository extends JpaRepository<Reservation, Long> {

    boolean existsBySalleId(Long salleId);

    /** Nombre de réservations ayant ce statut qui chevauchent [debut, fin[ sur la salle. */
    @Query("select count(r) from Reservation r where r.salle.id = :salleId and r.statut = :statut "
            + "and r.dateDebut < :fin and r.dateFin > :debut")
    long compterChevauchements(@Param("salleId") Long salleId, @Param("statut") StatutReservation statut,
                               @Param("debut") LocalDateTime debut, @Param("fin") LocalDateTime fin);

    /** Ids des salles occupées sur le créneau. */
    @Query("select distinct r.salle.id from Reservation r where r.statut = :statut "
            + "and r.dateDebut < :fin and r.dateFin > :debut")
    List<Long> sallesOccupees(@Param("statut") StatutReservation statut,
                              @Param("debut") LocalDateTime debut, @Param("fin") LocalDateTime fin);

    @Query("select r from Reservation r where r.salle.id = :salleId and r.statut = :statut "
            + "and r.dateDebut < :fin and r.dateFin > :debut order by r.dateDebut")
    List<Reservation> creneaux(@Param("salleId") Long salleId, @Param("statut") StatutReservation statut,
                               @Param("debut") LocalDateTime debut, @Param("fin") LocalDateTime fin);

    @EntityGraph(attributePaths = {"salle", "utilisateur"})
    List<Reservation> findByUtilisateurIdOrderByDateDebutDesc(Long utilisateurId);

    @EntityGraph(attributePaths = {"salle", "utilisateur"})
    List<Reservation> findByStatutOrderByDateDebutAsc(StatutReservation statut);

    // ---------- S5-A2 / S5-C3 ----------

    /** Vue administrateur : toutes les réservations (le filtrage se fait dans le service). */
    @EntityGraph(attributePaths = {"salle", "utilisateur"})
    List<Reservation> findAllByOrderByDateDebutDesc();

    /** Verrou en écriture : évite une double annulation / validation (et une double restitution du stock). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Reservation r where r.id = :id")
    Optional<Reservation> findByIdForUpdate(@Param("id") Long id);

    // ---------- S6-C3 : rappels ----------

    /**
     * Ids des réservations à rappeler : confirmées, qui commencent entre maintenant et la limite,
     * dont le titulaire n'est pas admin et qui n'ont pas encore de notification de ce type.
     */
    @Query("select r.id from Reservation r where r.statut = :statut "
            + "and r.dateDebut > :maintenant and r.dateDebut <= :limite "
            + "and r.utilisateur.role <> :roleExclu "
            + "and not exists (select n.id from Notification n where n.reservation = r and n.type = :type) "
            + "order by r.dateDebut")
    List<Long> aRappeler(@Param("statut") StatutReservation statut,
                         @Param("maintenant") LocalDateTime maintenant,
                         @Param("limite") LocalDateTime limite,
                         @Param("roleExclu") Role roleExclu,
                         @Param("type") TypeNotification type);

    // ---------- S5-B2 ----------

    /** Toutes les salles : réservations du statut donné qui touchent la période [debut, fin[. */
    @Query("select r from Reservation r join fetch r.salle join fetch r.utilisateur "
            + "where r.statut = :statut and r.dateDebut < :fin and r.dateFin > :debut "
            + "order by r.salle.batiment, r.salle.nom, r.dateDebut")
    List<Reservation> creneauxPeriode(@Param("statut") StatutReservation statut,
                                      @Param("debut") LocalDateTime debut, @Param("fin") LocalDateTime fin);

    /** Réservations en cours ou à venir d'une salle. */
    @Query("select r from Reservation r join fetch r.utilisateur "
            + "where r.salle.id = :salleId and r.statut in :statuts and r.dateFin > :maintenant "
            + "order by r.dateDebut")
    List<Reservation> aVenirSalle(@Param("salleId") Long salleId,
                                  @Param("statuts") Collection<StatutReservation> statuts,
                                  @Param("maintenant") LocalDateTime maintenant);

    /** Historique d'une salle, du plus récent au plus ancien (utiliser Pageable pour limiter). */
    @Query("select r from Reservation r join fetch r.utilisateur "
            + "where r.salle.id = :salleId and r.statut in :statuts and r.dateFin <= :maintenant "
            + "order by r.dateDebut desc")
    List<Reservation> passeesSalle(@Param("salleId") Long salleId,
                                   @Param("statuts") Collection<StatutReservation> statuts,
                                   @Param("maintenant") LocalDateTime maintenant, Pageable pageable);

    /** Réservations d'une salle qui touchent la période [debut, fin[ (agenda hebdomadaire). */
    @Query("select r from Reservation r join fetch r.utilisateur "
            + "where r.salle.id = :salleId and r.statut in :statuts "
            + "and r.dateDebut < :fin and r.dateFin > :debut order by r.dateDebut")
    List<Reservation> agendaSalle(@Param("salleId") Long salleId,
                                  @Param("statuts") Collection<StatutReservation> statuts,
                                  @Param("debut") LocalDateTime debut, @Param("fin") LocalDateTime fin);
}