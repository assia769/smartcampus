# ---------------------------------------------------------------------------
# Infrastructure de l'application SmartCampus (deployee par Jenkins).
# Terraform decrit le resultat voulu : un reseau, un volume et trois
# conteneurs Docker (base de donnees, API, frontend).
# ---------------------------------------------------------------------------

terraform {
  required_providers {
    # Fournisseur Docker : permet a Terraform de creer reseaux, volumes
    # et conteneurs. La version est fixee pour des builds reproductibles.
    docker = {
      source  = "kreuzwerker/docker"
      version = "3.9.0"
    }
  }

  # L'etat (la memoire de Terraform sur ce qu'il a cree) est garde hors de
  # l'espace de travail Jenkins : ainsi, d'un build a l'autre, Terraform
  # retrouve les ressources existantes et ne remplace que ce qui change.
  backend "local" {
    path = "/var/lib/jenkins/terraform-state/smartcampus-app.tfstate"
  }
}

# Utilise le Docker local de la machine ou tourne Jenkins.
provider "docker" {}

# ---------------------------- Variables ------------------------------------

# Numero de version des images (numero de build Jenkins) : permet de savoir
# quelle version tourne et force le remplacement de l'ancienne.
variable "tag" {
  type = string
}

# Mot de passe PostgreSQL. "sensitive" masque la valeur dans les journaux
# de Terraform. Elle ne doit jamais etre ecrite en clair dans le depot.
variable "db_password" {
  type      = string
  sensitive = true
}

# Cle de signature des jetons de connexion (JWT), egalement masquee.
variable "jwt_secret" {
  type      = string
  sensitive = true
}

# ---------------------------- Reseau et stockage ---------------------------

# Reseau prive : les conteneurs s'y joignent par leur alias (db, api).
resource "docker_network" "app" {
  name = "tf-smartcampus"
}

# Volume persistant : les donnees PostgreSQL survivent au remplacement
# du conteneur (seul un "terraform destroy" le supprimerait).
resource "docker_volume" "db" {
  name = "tf-db-data"
}

# Image PostgreSQL, conservee localement pour eviter de la retelecharger.
resource "docker_image" "postgres" {
  name         = "postgres:16-alpine"
  keep_locally = true
}

# ---------------------------- Base de donnees ------------------------------

resource "docker_container" "db" {
  name    = "tf-db"
  image   = docker_image.postgres.image_id
  # Redemarre le conteneur apres un arret anormal (sauf arret volontaire).
  restart = "unless-stopped"

  env = [
    "POSTGRES_DB=smartcampus",
    "POSTGRES_USER=smartcampus",
    "POSTGRES_PASSWORD=${var.db_password}",
  ]

  # Port 5434 de la machine, limite a 127.0.0.1 : la base n'est pas
  # accessible depuis l'exterieur.
  ports {
    internal = 5432
    external = 5434
    ip       = "127.0.0.1"
  }

  # Donnees stockees dans le volume persistant.
  volumes {
    volume_name    = docker_volume.db.name
    container_path = "/var/lib/postgresql/data"
  }

  # Alias "db" : l'API s'y connecte avec jdbc:postgresql://db:5432/...
  networks_advanced {
    name    = docker_network.app.name
    aliases = ["db"]
  }
}

# ---------------------------- API (Spring Boot) ----------------------------

resource "docker_container" "api" {
  name    = "tf-api"
  # Image construite par Jenkins pour ce build.
  image   = "smartcampus:${var.tag}"
  restart = "unless-stopped"
  # Demarre apres le conteneur de la base.
  depends_on = [docker_container.db]

  # Configuration par variables d'environnement (lues par Spring Boot).
  env = [
    "SPRING_DATASOURCE_URL=jdbc:postgresql://db:5432/smartcampus",
    "SPRING_DATASOURCE_USERNAME=smartcampus",
    "SPRING_DATASOURCE_PASSWORD=${var.db_password}",
    # Adresse utilisee dans les liens des e-mails.
    "APP_FRONTEND_URL=http://localhost:3001",
    "APP_JWT_SECRET=${var.jwt_secret}",
  ]

  # API exposee sur 127.0.0.1:8083 (acces local uniquement).
  ports {
    internal = 8081
    external = 8083
    ip       = "127.0.0.1"
  }

  # Alias "api" : le frontend (Nginx) relaie /api vers api:8081.
  networks_advanced {
    name    = docker_network.app.name
    aliases = ["api"]
  }
}

# ---------------------------- Frontend (React + Nginx) ---------------------

resource "docker_container" "frontend" {
  name       = "tf-frontend"
  image      = "smartcampus-frontend:${var.tag}"
  restart    = "unless-stopped"
  # Demarre apres l'API, que Nginx contacte pour les requetes /api.
  depends_on = [docker_container.api]

  # Seul point d'entree visible : http://localhost:3001
  ports {
    internal = 80
    external = 3001
  }

  networks_advanced {
    name = docker_network.app.name
  }
}