package ma.ensak.smartcampus.config;

import ma.ensak.smartcampus.auth.JwtAuthFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import jakarta.servlet.http.HttpServletResponse;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, JwtAuthFilter jwtFilter) throws Exception {
        http.csrf(c -> c.disable())
            .cors(Customizer.withDefaults())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(e -> e
    .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED))
    .accessDeniedHandler(accessDeniedHandler()))
            .authorizeHttpRequests(a -> a
    .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
    .requestMatchers("/api/auth/login", "/api/auth/forgot-password", "/api/auth/reset-password").permitAll()
    // Contact du technicien : visible aussi sur la page de connexion (avant authentification)
    .requestMatchers(HttpMethod.GET, "/api/support").permitAll()
    .requestMatchers("/error").permitAll()
    // ADMIN uniquement
    .requestMatchers("/api/admin/**").hasRole("ADMIN")
    .requestMatchers(HttpMethod.POST, "/api/salles/**").hasRole("ADMIN")
    .requestMatchers(HttpMethod.PUT, "/api/salles/**").hasRole("ADMIN")
    .requestMatchers(HttpMethod.DELETE, "/api/salles/**").hasRole("ADMIN")
        .requestMatchers("/api/reservations/en-attente").hasRole("ADMIN")
    .requestMatchers(HttpMethod.POST, "/api/reservations/*/valider", "/api/reservations/*/refuser").hasRole("ADMIN")
    .requestMatchers(HttpMethod.GET, "/api/reservations/admin").hasRole("ADMIN")
    .requestMatchers(HttpMethod.POST, "/api/reservations/*/annuler-admin").hasRole("ADMIN")
    // SUPERVISEUR + ADMIN
    .requestMatchers("/api/stock/**").hasAnyRole("SUPERVISEUR", "ADMIN")
    // Réserver / voir / annuler : pas le superviseur
    .requestMatchers(HttpMethod.POST, "/api/reservations").hasAnyRole("ETUDIANT", "ENSEIGNANT", "ADMIN")
    .requestMatchers("/api/reservations/mes").hasAnyRole("ETUDIANT", "ENSEIGNANT", "ADMIN")
    .requestMatchers(HttpMethod.DELETE, "/api/reservations/*").hasAnyRole("ETUDIANT", "ENSEIGNANT", "ADMIN")
    .anyRequest().authenticated())
            .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration cfg = new CorsConfiguration();
        cfg.setAllowedOrigins(List.of("http://localhost:3000","http://localhost:5173", "http://localhost:4200"));
        cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        cfg.setAllowedHeaders(List.of("*"));
        UrlBasedCorsConfigurationSource src = new UrlBasedCorsConfigurationSource();
        src.registerCorsConfiguration("/**", cfg);
        return src;
    }
    @Bean
public AccessDeniedHandler accessDeniedHandler() {
    return (request, response, ex) -> {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"status\":403,\"message\":\"Accès refusé\"}");
    };
}
}