package ma.ensak.smartcampus.service;

import ma.ensak.smartcampus.entity.LigneMaterielReservation;
import ma.ensak.smartcampus.entity.Materiel;
import ma.ensak.smartcampus.entity.Reservation;
import ma.ensak.smartcampus.entity.Salle;
import ma.ensak.smartcampus.entity.User;
import ma.ensak.smartcampus.enums.EtatSalle;
import ma.ensak.smartcampus.enums.Role;
import ma.ensak.smartcampus.enums.StatutReservation;
import ma.ensak.smartcampus.enums.TypeSalle;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** Fabriques d'objets partagées par les tests de service (aucun accès à la base de données). */
final class TestData {

    private TestData() { }

    /** User n'a pas de setId : l'identifiant est posé par réflexion. */
    static User user(Long id, String email, Role role) {
        User u = new User("Test " + role.name(), email, "hash", null, role);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    static Salle salle(Long id, String nom, TypeSalle type, EtatSalle etat) {
        Salle s = new Salle();
        s.setId(id);
        s.setNom(nom);
        s.setBatiment("A");
        s.setCapacite(30);
        s.setType(type);
        s.setEtat(etat);
        return s;
    }

    static Materiel materiel(Long id, String designation, int total, int disponible, String etat) {
        Materiel m = new Materiel(designation, total, etat);
        m.setId(id);
        m.setQuantiteDisponible(disponible);
        return m;
    }

    static Reservation reservation(Long id, User utilisateur, Salle salle,
                                   LocalDateTime debut, LocalDateTime fin, StatutReservation statut) {
        Reservation r = new Reservation();
        r.setId(id);
        r.setUtilisateur(utilisateur);
        r.setSalle(salle);
        r.setDateDebut(debut);
        r.setDateFin(fin);
        r.setStatut(statut);
        return r;
    }

    static Reservation avecMateriel(Reservation r, Materiel m, int quantite) {
        r.ajouterLigneMateriel(new LigneMaterielReservation(m, quantite));
        return r;
    }

    /** Un créneau valide (futur, dans les horaires 08:00-20:00). */
    static LocalDateTime dansTroisJours(int heure) {
        return LocalDate.now().plusDays(3).atTime(heure, 0);
    }
}