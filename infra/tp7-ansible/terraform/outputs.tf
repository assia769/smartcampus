# Sortie "inventaire" : le texte de l'inventaire Ansible
output "inventaire" {
  # Remplit hosts.tftpl avec la liste des noeuds de main.tf
  value = templatefile("${path.module}/hosts.tftpl", {
    noeuds = local.noeuds
  })
}
