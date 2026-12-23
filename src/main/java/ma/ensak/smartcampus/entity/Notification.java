package ma.ensak.smartcampus.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import ma.ensak.smartcampus.enums.StatutEnvoi;
import ma.ensak.smartcampus.enums.TypeNotification;

@Entity
@Table(name = "notifications",
        uniqueConstraints = @UniqueConstraint(name = "uk_notification_destinataire_reservation_type",
                columnNames = {"destinataire_id", "reservation_id", "type"}),
        indexes = @Index(name = "idx_notification_envoi", columnList = "statut_envoi,tentatives"))
public class Notification {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private TypeNotification type;

    @Column(nullable = false, length = 200)
    private String sujet;

    @Column(nullable = false, length = 2000)
    private String message;

    @Column(name = "date_creation", nullable = false)
    private LocalDateTime dateCreation = LocalDateTime.now();

    @Column(name = "date_envoi")
    private LocalDateTime dateEnvoi;

    /** Statut de l'envoi par e-mail (si le canal e-mail est activé), sinon ENVOYE dès la création. */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StatutEnvoi statutEnvoi = StatutEnvoi.EN_ATTENTE;

    /** Notification lue dans l'application (cloche avec compteur). */
    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean lue = false;

    /** Nombre de tentatives d'envoi par e-mail. */
    @Column(nullable = false, columnDefinition = "integer default 0")
    private int tentatives = 0;

    @Column(name = "derniere_erreur", length = 500)
    private String derniereErreur;

    @Column(name = "date_dernier_essai")
    private LocalDateTime dateDernierEssai;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "destinataire_id", nullable = false)
    private User destinataire;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "reservation_id", nullable = false)
    private Reservation reservation;

    protected Notification() { }

    /** Notification affichée dans l'application seulement : considérée comme « envoyée » dès sa création. */
    public Notification(TypeNotification type, String sujet, String message,
                        User destinataire, Reservation reservation) {
        this(type, sujet, message, destinataire, reservation, false);
    }

    /**
     * @param aEnvoyerParEmail true : le statut reste EN_ATTENTE jusqu'à l'envoi de l'e-mail (par la tâche planifiée) ;
     *                         false : ENVOYE immédiatement (cloche seulement).
     */
    public Notification(TypeNotification type, String sujet, String message,
                        User destinataire, Reservation reservation, boolean aEnvoyerParEmail) {
        this.type = type;
        this.sujet = sujet;
        this.message = message;
        this.destinataire = destinataire;
        this.reservation = reservation;
        if (aEnvoyerParEmail) {
            this.statutEnvoi = StatutEnvoi.EN_ATTENTE;
        } else {
            this.statutEnvoi = StatutEnvoi.ENVOYE;
            this.dateEnvoi = LocalDateTime.now();
        }
    }

    // ---------- Suivi de l'envoi ----------

    public void marquerEnvoyee() {
        LocalDateTime maintenant = LocalDateTime.now();
        this.statutEnvoi = StatutEnvoi.ENVOYE;
        this.dateEnvoi = maintenant;
        this.dateDernierEssai = maintenant;
        this.tentatives++;
        this.derniereErreur = null;
    }

    public void marquerEchec(String erreur) {
        this.statutEnvoi = StatutEnvoi.ECHEC;
        this.dateDernierEssai = LocalDateTime.now();
        this.tentatives++;
        String e = (erreur == null || erreur.isBlank()) ? "Erreur inconnue" : erreur;
        this.derniereErreur = e.length() > 500 ? e.substring(0, 500) : e;
    }

    /** Renvoi manuel par un administrateur : repart de zéro. */
    public void reprogrammer() {
        this.statutEnvoi = StatutEnvoi.EN_ATTENTE;
        this.tentatives = 0;
        this.derniereErreur = null;
        this.dateDernierEssai = null;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public TypeNotification getType() { return type; }
    public void setType(TypeNotification type) { this.type = type; }
    public String getSujet() { return sujet; }
    public void setSujet(String sujet) { this.sujet = sujet; }
    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }
    public LocalDateTime getDateCreation() { return dateCreation; }
    public void setDateCreation(LocalDateTime dateCreation) { this.dateCreation = dateCreation; }
    public LocalDateTime getDateEnvoi() { return dateEnvoi; }
    public void setDateEnvoi(LocalDateTime dateEnvoi) { this.dateEnvoi = dateEnvoi; }
    public StatutEnvoi getStatutEnvoi() { return statutEnvoi; }
    public void setStatutEnvoi(StatutEnvoi statutEnvoi) { this.statutEnvoi = statutEnvoi; }
    public boolean isLue() { return lue; }
    public void setLue(boolean lue) { this.lue = lue; }
    public int getTentatives() { return tentatives; }
    public String getDerniereErreur() { return derniereErreur; }
    public LocalDateTime getDateDernierEssai() { return dateDernierEssai; }
    public User getDestinataire() { return destinataire; }
    public void setDestinataire(User destinataire) { this.destinataire = destinataire; }
    public Reservation getReservation() { return reservation; }
    public void setReservation(Reservation reservation) { this.reservation = reservation; }
}