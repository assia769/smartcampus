terraform {
  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = "3.9.0"
    }
  }

  backend "local" {
    path = "/var/lib/jenkins/terraform-state/smartcampus-app.tfstate"
  }
}

provider "docker" {}

variable "tag" {
  type = string
}

variable "db_password" {
  type      = string
  sensitive = true
}

variable "jwt_secret" {
  type      = string
  sensitive = true
}

resource "docker_network" "app" {
  name = "tf-smartcampus"
}

resource "docker_volume" "db" {
  name = "tf-db-data"
}

resource "docker_image" "postgres" {
  name         = "postgres:16-alpine"
  keep_locally = true
}

resource "docker_container" "db" {
  name    = "tf-db"
  image   = docker_image.postgres.image_id
  restart = "unless-stopped"

  env = [
    "POSTGRES_DB=smartcampus",
    "POSTGRES_USER=smartcampus",
    "POSTGRES_PASSWORD=${var.db_password}",
  ]

  ports {
    internal = 5432
    external = 5434
    ip       = "127.0.0.1"
  }

  volumes {
    volume_name    = docker_volume.db.name
    container_path = "/var/lib/postgresql/data"
  }

  networks_advanced {
    name    = docker_network.app.name
    aliases = ["db"]
  }
}

resource "docker_container" "api" {
  name       = "tf-api"
  image      = "smartcampus:${var.tag}"
  restart    = "unless-stopped"
  depends_on = [docker_container.db]

  env = [
    "SPRING_DATASOURCE_URL=jdbc:postgresql://db:5432/smartcampus",
    "SPRING_DATASOURCE_USERNAME=smartcampus",
    "SPRING_DATASOURCE_PASSWORD=${var.db_password}",
    "APP_FRONTEND_URL=http://localhost:3001",
    "APP_JWT_SECRET=${var.jwt_secret}",
  ]

  ports {
    internal = 8081
    external = 8083
    ip       = "127.0.0.1"
  }

  networks_advanced {
    name    = docker_network.app.name
    aliases = ["api"]
  }
}

resource "docker_container" "frontend" {
  name       = "tf-frontend"
  image      = "smartcampus-frontend:${var.tag}"
  restart    = "unless-stopped"
  depends_on = [docker_container.api]

  ports {
    internal = 80
    external = 3001
  }

  networks_advanced {
    name = docker_network.app.name
  }
}