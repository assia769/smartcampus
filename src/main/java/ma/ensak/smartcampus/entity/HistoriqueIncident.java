package ma.ensak.smartcampus.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import ma.ensak.smartcampus.enums.StatutIncident;

/** Une ligne par événement : déclaration, changement de statut, mise hors service. */
@Entity
@Table(name = "historique_incidents")
public class HistoriqueIncident {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "incident_id", nullable = false)
    private Incident incident;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StatutIncident statut;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "auteur_id", nullable = false)
    private User auteur;

    @Column(name = "date_evenement", nullable = false)
    private LocalDateTime date = LocalDateTime.now();

    @Column(length = 200)
    private String commentaire;

    protected HistoriqueIncident() { }

    public HistoriqueIncident(Incident incident, User auteur, String commentaire) {
        this.incident = incident;
        this.statut = incident.getStatut();
        this.auteur = auteur;
        this.commentaire = commentaire;
    }

    public StatutIncident getStatut() { return statut; }
    public User getAuteur() { return auteur; }
    public LocalDateTime getDate() { return date; }
    public String getCommentaire() { return commentaire; }
}
