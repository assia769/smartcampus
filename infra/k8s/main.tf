resource "terraform_data" "cluster" {
  triggers_replace = [timestamp()]

  provisioner "local-exec" {
    command = <<-EOT
      # Cluster déjà démarré : rien à faire
      minikube status && exit 0

      # Supprimer un profil cassé (sans conteneur)
      docker container inspect minikube > /dev/null 2>&1 || minikube delete

      # Télécharger l'image de base si elle manque
      IMG=gcr.io/k8s-minikube/kicbase:v0.0.51
      if ! docker image inspect $IMG > /dev/null 2>&1; then
        getent hosts gcr.io || { echo "Pas de DNS : verifier la connexion"; exit 1; }
        for i in $(seq 1 10); do
          docker pull $IMG && break
          sleep 15
        done
      fi

      minikube start --driver=docker --memory=3072 --cpus=2
    EOT
  }
}