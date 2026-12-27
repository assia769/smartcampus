package ma.ensak.smartcampus.profil;

import ma.ensak.smartcampus.entity.User;
import ma.ensak.smartcampus.enums.Role;

public class ProfilDtos {

    public record ProfilResponse(Long id, String nom, String email, String telephone, Role role) {
        public static ProfilResponse from(User u) {
            return new ProfilResponse(u.getId(), u.getNom(), u.getEmail(), u.getTelephone(), u.getRole());
        }
    }

    // Seuls nom et téléphone sont modifiables : ni l'e-mail ni le rôle
    public record UpdateProfilRequest(String nom, String telephone) {}

    public record ChangePasswordRequest(String motDePasseActuel, String nouveauMotDePasse) {}
}