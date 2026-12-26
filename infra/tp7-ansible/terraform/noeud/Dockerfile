# Image de départ : Ubuntu 24.04, sans Nginx
FROM ubuntu:24.04

# RUN : exécuter des commandes pendant la construction. D'abord, télécharger la liste des paquets
RUN apt-get update \
# Installer : serveur SSH, Python (pour Ansible) et sudo ; -y répond "oui" automatiquement
 && apt-get install -y --no-install-recommends openssh-server python3 python3-apt sudo \
# Supprimer les listes téléchargées pour alléger l'image 
&& rm -rf /var/lib/apt/lists/* \
# Créer le dossier nécessaire au démarrage du serveur SSH
 && mkdir -p /run/sshd \
# Créer l'utilisateur "deploy" : -m crée son dossier personnel, -s choisit le shell bash
 && useradd -m -s /bin/bash deploy \
# Aucun mot de passe ne peut fonctionner : connexion par clé SSH
 && usermod -p '*' deploy \
# Autoriser deploy à utiliser sudo sans mot de passe
 && echo "deploy ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/deploy \
# Protéger ce fichier : lecture seule pour root et son groupe
 && chmod 440 /etc/sudoers.d/deploy

# Copier la clé publique du PC dans la liste des clés autorisées de deploy
COPY cle.pub /home/deploy/.ssh/authorized_keys

# Donner le dossier .ssh à deploy (-R : avec tout son contenu)
RUN chown -R deploy:deploy /home/deploy/.ssh \
# Dossier : seul deploy peut lire, écrire et entrer
 && chmod 700 /home/deploy/.ssh \
# Fichier des clés : seul deploy peut lire et écrire
 && chmod 600 /home/deploy/.ssh/authorized_keys

# Indiquer les ports utilisés : 22 (SSH) et 80 (web), sans les publier
EXPOSE 22 80

# Au démarrage : lancer SSH au premier plan (-D) et afficher ses messages (-e)
CMD ["/usr/sbin/sshd", "-D", "-e"]