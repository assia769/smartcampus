resource "terraform_data" "cluster" {
  triggers_replace = [timestamp()]

  provisioner "local-exec" {
    command = <<-EOT
      # Cluster déjà démarré : rien à faire
      minikube status && exit 0

      # Télécharger l'image de base, avec reprise après coupure
      IMG=gcr.io/k8s-minikube/kicbase:v0.0.51
      for i in $(seq 1 5); do
        docker image inspect $IMG > /dev/null 2>&1 && break
        timeout 600 docker pull $IMG
      done

      minikube start --driver=docker --memory=3072 --cpus=2
    EOT
  }
}