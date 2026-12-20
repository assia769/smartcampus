# Déclare le provider Docker et sa version
terraform {
  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 3.0"
    }
  }
}

# Connexion au Docker local (socket par défaut)
provider "docker" {}

# Données de nos serveurs : nom -> port SSH et port HTTP sur le poste
locals {
  noeuds = {
    web1 = { ssh = 2221, http = 8081 }
    # 8092 au lieu de 8082 : ce port est pris par smartcampus-api
    web2 = { ssh = 2222, http = 8092 }
  }
}

# Construit l'image du serveur vierge à partir de noeud/Dockerfile
resource "docker_image" "noeud" {
  name         = "smartcampus-noeud:1.0"
  # Garde l'image après destroy (évite un nouveau build lent)
  keep_locally = true
  build {
    context = "${path.module}/noeud"
  }
  # Reconstruit l'image si le Dockerfile ou la clé changent
  triggers = {
    dockerfile = filesha1("${path.module}/noeud/Dockerfile")
    cle        = filesha1("${path.module}/noeud/cle.pub")
  }
}

# Un conteneur par entrée de locals.noeuds (for_each) : web1 et web2
resource "docker_container" "web" {
  for_each = local.noeuds
  name     = each.key
  hostname = each.key
  image    = docker_image.noeud.image_id

  # Port 22 (SSH) du serveur -> port SSH du poste
  ports {
    internal = 22
    external = each.value.ssh
  }
  # Port 80 (HTTP) du serveur -> port HTTP du poste
  ports {
    internal = 80
    external = each.value.http
  }
}
