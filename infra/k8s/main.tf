resource "terraform_data" "cluster" {
  triggers_replace = [timestamp()]

  provisioner "local-exec" {
    command = "minikube start --driver=docker --memory=4096 --cpus=2"
  }
}