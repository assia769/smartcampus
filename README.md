# SmartCampus
# SmartCampus

Plateforme web de **gestion et de réservation des salles** de l'ENSA Khouribga, livrée par une chaîne **DevOps** complète : Jira, GitHub, Jenkins, Docker, Kubernetes, Terraform et Ansible.

> Projet de l'option **SCIL** (Sécurité, Cloud et Ingénierie Logicielle), Génie Informatique, ENSA Khouribga, 2026-2027.
> Encadrant : Pr. KAROUM.

## Sommaire

1. [Présentation](#1-présentation)
2. [Rôles et fonctionnalités](#2-rôles-et-fonctionnalités)
3. [Architecture et technologies](#3-architecture-et-technologies)
4. [Structure du dépôt](#4-structure-du-dépôt)
5. [Démarrage rapide avec Docker Compose](#5-démarrage-rapide-avec-docker-compose)
6. [Configuration](#6-configuration)
7. [Développement local](#7-développement-local)
8. [API](#8-api)
9. [Tests](#9-tests)
10. [Chaîne DevOps](#10-chaîne-devops)
11. [Déploiement sur Kubernetes (Minikube)](#11-déploiement-sur-kubernetes-minikube)
12. [Sécurité](#12-sécurité)
13. [Organisation de l'équipe](#13-organisation-de-léquipe)
14. [Limites et perspectives](#14-limites-et-perspectives)

---

## 1. Présentation

SmartCampus permet aux étudiants et aux enseignants de **trouver une salle libre**, de **la réserver** (avec du matériel si besoin) et d'être **notifiés**, tandis que l'administration **valide les demandes sensibles** et pilote les salles, les utilisateurs et le stock.

Points forts :

| Point | Principe |
|---|---|
| Pas de double réservation | La salle est verrouillée en base pendant le contrôle de chevauchement. |
| Toujours une solution | Si la salle voulue est occupée, l'application propose d'autres salles libres au même créneau. |
| Stock fiable | Le matériel d'une demande d'amphithéâtre n'est prélevé qu'à la confirmation. |
| Droits côté serveur | L'accès est contrôlé par Spring Security : masquer un bouton ne protège pas une action. |
| Prêt pour plusieurs répliques | Un verrou en base évite que plusieurs instances du backend envoient le même e-mail. |

## 2. Rôles et fonctionnalités

### Rôles

| Rôle | Description |
|---|---|
| Étudiant | Consulte les salles, réserve, annule, signale un problème, donne un avis. |
| Enseignant | Droits de l'étudiant, plus la demande d'un amphithéâtre soumise à validation. |
| Superviseur | Gère le stock de matériel (quantités, état). |
| Admin | Gère les salles, les utilisateurs, les validations, les incidents et consulte les avis. |

Les comptes **Étudiant, Enseignant et Superviseur sont créés par l'administrateur**, avec une adresse institutionnelle en `@ensak.ma`. Un compte désactivé ne peut plus ouvrir de session.

### Modules

| Module | Fonctionnalités |
|---|---|
| Authentification | Connexion par e-mail et mot de passe (JWT), mot de passe oublié par e-mail, rôles. Mot de passe de 8 caractères minimum, stocké haché (BCrypt). |
| Salles | Liste et recherche (capacité, bâtiment, équipements), fiche salle, calendrier hebdomadaire, salles alternatives. |
| Réservation | Date, heure et durée sans chevauchement, annulation avant le début, historique, matériel optionnel. |
| Amphithéâtres | Demande « En attente » jusqu'à la décision de l'admin (acceptée, ou refusée avec motif). |
| Notifications | Confirmation, rappel avant le début, annulation, avec compteur dans l'application et envoi par e-mail. |
| Incidents | Signalement, suivi Ouvert → En cours → Résolu, mise hors service d'une salle. |
| Avis | Note de 1 à 5 et commentaire, consultés par l'admin. |
| Stock | Ajout, modification et retrait de matériel, alerte de stock faible. |
| Administration | Création, recherche, modification du rôle et désactivation des comptes ; gestion des salles et équipements ; validation des amphithéâtres. |
| Profil et support | Modification du profil et du mot de passe, contact du technicien. |

### Règles de gestion

- Aucune réservation ne peut chevaucher une autre sur la même salle.
- Une salle « hors service » n'est pas réservable.
- Le matériel n'est réservable que dans la limite du stock disponible.
- Une demande d'amphithéâtre non validée reste « En attente ».
- L'annulation est possible avant le début de la réservation.
- La durée maximale d'une réservation est configurable (240 minutes par défaut), entre 08h00 et 20h00.

### Autorisations

| Action | Étudiant | Enseignant | Superviseur | Admin |
|---|:-:|:-:|:-:|:-:|
| Consulter salles, équipements, calendrier | oui | oui | oui | oui |
| Réserver une salle, matériel compris | oui | oui | - | oui |
| Demander un amphithéâtre | - | oui | - | oui |
| Valider ou refuser un amphithéâtre | - | - | - | oui |
| Annuler toute réservation | - | - | - | oui |
| Gérer le stock | - | - | oui | oui |
| Signaler un incident | oui | oui | oui | oui |
| Traiter les incidents, mettre une salle hors service | - | - | - | oui |
| Envoyer un avis | oui | oui | oui | - |
| Gérer salles, équipements et utilisateurs | - | - | - | oui |

Un accès interdit renvoie **403** ; une requête sans jeton valide renvoie **401**.

## 3. Architecture et technologies

```
Navigateur ──► Frontend (React + Nginx) ──/api──► API (Spring Boot) ──► PostgreSQL 16
                                                        │
                                                        └──► Serveur d'e-mail (Mailpit en test, Gmail en démonstration)
```

L'interface ne parle jamais à la base : toute demande passe par l'API, qui contrôle les droits et les règles de gestion avant d'écrire.

| Couche | Technologies |
|---|---|
| Backend | Java 17, Spring Boot 4, Spring Security, JWT, BCrypt, Spring Data JPA, Hibernate, Maven |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, React Router, Framer Motion |
| Base de données | PostgreSQL 16 |
| E-mails | Mailpit (test), Gmail SMTP (démonstration) |
| Conteneurs | Docker, Docker Compose, Nginx |
| Orchestration | Kubernetes (Minikube) |
| CI/CD | Jenkins (pipeline as code) |
| Infrastructure | Terraform (provider Docker), Ansible |
| Planification | Jira, GitHub (branches et Pull Requests) |

## 4. Structure du dépôt

```
smartcampus/
├── src/main/java/ma/ensak/smartcampus/
│   ├── auth/          connexion, filtre JWT
│   ├── config/        sécurité, gestion des erreurs, données de démarrage
│   ├── dto/           objets d'échange avec l'API
│   ├── entity/        entités JPA et repositories
│   ├── enums/         rôles, statuts, types
│   ├── salle/         contrôleur des salles
│   ├── reservation/   contrôleur des réservations
│   ├── incident/      contrôleur des incidents
│   ├── notification/  tâches planifiées (rappels, envoi des e-mails)
│   ├── stock/         contrôleur du stock
│   └── service/       logique métier
├── src/test/          tests automatisés
├── frontend/          application React (Dockerfile, nginx.conf)
├── k8s/               manifestes Kubernetes
├── infra/             Terraform et Ansible
├── Dockerfile         image du backend
├── compose.yaml       environnement complet (front, API, base, Mailpit)
├── docker-compose.gmail.yml   surcharge pour envoyer de vrais e-mails
├── Jenkinsfile        pipeline CI/CD
└── pom.xml
```

## 5. Démarrage rapide avec Docker Compose

### Prérequis

- Java 17 et Maven (le wrapper `mvnw` est fourni)
- Docker et Docker Compose
- Node.js 22 (seulement pour le développement du frontend hors Docker)

### Étapes

**1. Créer le fichier `.env`** à la racine (il est ignoré par Git) :

```env
POSTGRES_PASSWORD=choisir-un-mot-de-passe
JWT_SECRET=choisir-une-longue-valeur-aleatoire
```

**2. Construire le JAR** (le `Dockerfile` copie le JAR produit en local) :

```bash
./mvnw clean package -DskipTests      # Windows : .\mvnw.cmd clean package -DskipTests
```

**3. Construire les images et démarrer les conteneurs :**

```bash
docker compose up -d --build
docker compose ps
```

L'API démarre quand la base est déclarée saine (`healthy`), ce qui prend environ 40 secondes.

**4. Ouvrir l'application :**

| Service | Adresse |
|---|---|
| Interface | http://localhost:3000 |
| API | http://localhost:8082 |
| Boîte d'e-mails de test (Mailpit) | http://localhost:8025 |

Des comptes de démonstration (un par rôle, en `@ensak.ma`) sont créés au démarrage. Leurs mots de passe ne sont pas versionnés : demandez-les à l'équipe.

### Arrêt

```bash
docker compose down        # conserve les données (volume PostgreSQL)
docker compose down -v     # supprime aussi les données
```

### Envoyer de vrais e-mails avec Gmail

Par défaut, les e-mails vont dans Mailpit. Pour les envoyer réellement :

1. Créer un compte Gmail dédié, activer la validation en deux étapes, puis créer un **mot de passe d'application**.
2. Ajouter dans `.env` :

```env
MAIL_USERNAME=adresse.expeditrice@gmail.com
MAIL_PASSWORD=mot-de-passe-d-application
COMPOSE_PATH_SEPARATOR=:
COMPOSE_FILE=compose.yaml:docker-compose.gmail.yml
```

3. Relancer : `docker compose up -d --build`.

> Ne publiez jamais ces valeurs dans Git, dans une capture ou dans un message.

## 6. Configuration

Le backend est configuré par variables d'environnement (Spring les lit automatiquement).

| Variable | Rôle |
|---|---|
| `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` | Connexion à PostgreSQL |
| `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT` | Serveur d'e-mail (Mailpit par défaut) |
| `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` | Identifiants du serveur d'e-mail réel |
| `APP_MAIL_FROM` | Adresse d'expéditeur |
| `APP_FRONTEND_URL` | Adresse de base utilisée dans les liens des e-mails |
| `APP_JWT_SECRET` | Clé de signature des jetons de connexion |
| `APP_NOTIFICATIONS_EMAIL_ENABLED` | Active l'envoi des notifications par e-mail |
| `APP_NOTIFICATIONS_RAPPEL_DELAI_MINUTES` | Délai du rappel avant une réservation (120 par défaut) |

## 7. Développement local

**Backend**

```bash
./mvnw clean package -DskipTests
```

**Frontend** (avec rechargement automatique) :

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

Le serveur de développement Vite redirige les appels `/api` vers l'API (voir `frontend/vite.config.ts`). Gardez donc l'API démarrée avec Docker Compose.

## 8. API

Les routes protégées demandent l'en-tête `Authorization: Bearer <jeton>`. Le jeton est obtenu à la connexion et expire après 24 heures.

| Méthode | Route | Rôle requis | Description |
|---|---|---|---|
| POST | `/api/auth/login` | public | Connexion, renvoie le jeton |
| GET | `/api/admin/users` | ADMIN | Liste des utilisateurs |
| GET | `/api/admin/users?q=texte` | ADMIN | Recherche par nom ou e-mail |
| POST | `/api/admin/users` | ADMIN | Création d'un compte (domaine `@ensak.ma`, rôle ETUDIANT, ENSEIGNANT ou SUPERVISEUR) |
| PUT | `/api/admin/users/{id}` | ADMIN | Modification du nom et du téléphone |
| PUT | `/api/admin/users/{id}/role` | ADMIN | Changement de rôle |
| PUT | `/api/admin/users/{id}/statut` | ADMIN | Activation ou désactivation |

Les routes des salles, réservations, incidents, notifications et du stock sont décrites dans les contrôleurs (`salle/`, `reservation/`, `incident/`, `stock/`).

### Exemple

```bash
curl -s -X POST http://localhost:8082/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@ensak.ma","password":"<mot de passe>"}'
```

### Codes de réponse à connaître

| Code | Signification |
|---|---|
| 400 | Données invalides (domaine d'e-mail, mot de passe de moins de 8 caractères, rôle non autorisé, auto-attribution du rôle ADMIN) |
| 401 | Jeton absent ou invalide |
| 403 | Authentifié mais sans le droit requis, ou compte désactivé |
| 404 | Ressource inexistante |
| 409 | Conflit (e-mail déjà utilisé, créneau déjà réservé) |

## 9. Tests

```bash
./mvnw test
```

Le projet contient des tests automatisés du cycle de vie des incidents, de la recherche de salles et d'autres modules. Le build n°36 de Jenkins a exécuté 108 tests sans échec.

Les contrôles d'accès se vérifient aussi avec des appels directs à l'API : un compte étudiant sur `/api/admin/users` doit recevoir **403**, une requête sans jeton **401**.

## 10. Chaîne DevOps

```
Jira ──► GitHub ──► Jenkins ──► Docker ──► Terraform ──► Ansible
 (SC-xx)  (PR)      (build/test)  (images)   (conteneurs)  (vérification)

                    Kubernetes : déploiement sur Minikube (section 11)
```

| Outil | Rôle dans le projet |
|---|---|
| **Jira** | Tickets identifiés par une clé `SC-xx`, reprise dans les branches et les commits. |
| **GitHub** | Une branche par sujet (`feature/`, `fix/`, `test/`), Pull Request vers `main`, revue obligatoire. `main` est protégée : pas de push direct. |
| **Jenkins** | Pipeline versionné (`Jenkinsfile`), déclenché par interrogation du dépôt toutes les deux minutes. |
| **Docker** | Image du backend (Java 17) et du frontend (build Node puis Nginx), environnement complet avec Compose. |
| **Terraform** | Dossier `infra/app` : réseau, volume et trois conteneurs avec le tag du build. |
| **Ansible** | `infra/app/verify.yml` : vérifie que l'application répond et que l'API reste protégée. |
| **Kubernetes** | Manifestes dans `k8s/`, déployés sur Minikube. |

### Étapes du pipeline Jenkins

| # | Étape | Action |
|---|---|---|
| 1 | Checkout | Récupère le code |
| 2 | Build | `mvn -B clean package -DskipTests` |
| 3 | Test | `mvn -B test`, publication du rapport JUnit (un test en échec arrête le pipeline) |
| 4 | Docker build | Construit `smartcampus:<n° de build>` et `smartcampus-frontend:<n° de build>` |
| 5 | Infrastructure Terraform | `terraform apply` dans `infra/app` |
| 6 | Vérification Ansible | `ansible-playbook` sur `infra/app/verify.yml` |

Le pipeline ne déploie pas sur Kubernetes. Le cluster est déployé séparément (section 11).

### Workflow de contribution

1. Créer une branche à partir de `main` à jour : `git checkout -b feature/SC-xx-sujet`.
2. Commiter avec la clé Jira dans le message.
3. Ouvrir une Pull Request et demander la revue d'un autre membre. L'auteur ne s'auto-approuve pas.
4. Fusionner quand le pipeline est vert et la revue approuvée.

## 11. Déploiement sur Kubernetes (Minikube)

### Ce qui est déployé

| Objet | Nom | Rôle |
|---|---|---|
| Deployment | `smartcampus` | API, 3 répliques, port 8081 |
| Deployment | `frontend` | Interface Nginx, 2 répliques, port 80 |
| Deployment | `db` | PostgreSQL, 1 réplique, volume persistant de 1 Gio |
| Deployment | `mailpit` | Serveur d'e-mail de test (ports 1025 et 8025) |
| Services | `api`, `frontend`, `db`, `mailpit`, `smartcampus` | Accès stable aux Pods |
| ConfigMap | `smartcampus-config` | Paramètres non secrets |
| Secrets | `smartcampus-secret`, `smartcampus-jwt`, `smartcampus-mail` | Valeurs sensibles |

### Prérequis

Docker (démarré), [Minikube](https://minikube.sigs.k8s.io/) et `kubectl`.

### Déploiement pas à pas

**1. Démarrer le cluster**

```bash
minikube start --driver=docker --memory=4096 --cpus=2
```

Sur un PC avec peu de mémoire, utiliser `--memory=3072` et réduire les répliques de l'API à 1 (`kubectl scale deployment/smartcampus --replicas=1`).

**2. Construire les images et les charger dans Minikube**

```bash
./mvnw clean package -DskipTests
docker build -t smartcampus:3.1 .
docker build -t smartcampus-frontend:1.1 ./frontend
minikube image load smartcampus:3.1
minikube image load smartcampus-frontend:1.1
```

Chaque changement de code doit recevoir un **nouveau numéro de version** : avec `imagePullPolicy: IfNotPresent`, un ancien numéro ferait démarrer l'ancienne image.

**3. Créer le secret de la clé JWT (obligatoire, sinon les Pods restent en `CreateContainerConfigError`)**

PowerShell :

```powershell
$b = New-Object byte[] 64
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
kubectl create secret generic smartcampus-jwt --from-literal=APP_JWT_SECRET=$([Convert]::ToBase64String($b))
```

Linux, macOS ou WSL :

```bash
kubectl create secret generic smartcampus-jwt --from-literal=APP_JWT_SECRET=$(openssl rand -base64 64 | tr -d '\n')
```

Les trois répliques partagent cette clé : un jeton émis par un Pod reste valable sur les autres.

**4. (Facultatif) E-mails réels avec Gmail**

Sans ce secret, les Pods utilisent Mailpit. Pour envoyer de vrais e-mails, créer le Secret `smartcampus-mail` à partir de votre fichier `.env` (valeurs `MAIL_USERNAME` et `MAIL_PASSWORD`) :

```powershell
$m = @{}
Get-Content .env | ForEach-Object { if ($_ -match '^\s*([^#=\s][^=]*)=(.*)$') { $m[$matches[1].Trim()] = $matches[2].Trim() } }
kubectl create secret generic smartcampus-mail `
  "--from-literal=SPRING_MAIL_HOST=smtp.gmail.com" `
  "--from-literal=SPRING_MAIL_PORT=587" `
  "--from-literal=SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH=true" `
  "--from-literal=SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE=true" `
  "--from-literal=SPRING_MAIL_USERNAME=$($m['MAIL_USERNAME'])" `
  "--from-literal=SPRING_MAIL_PASSWORD=$($m['MAIL_PASSWORD'])" `
  "--from-literal=APP_MAIL_FROM=$($m['MAIL_USERNAME'])"
```

Le Secret `smartcampus-mail` est placé en dernier dans `envFrom` du Deployment : il remplace l'adresse de Mailpit par celle du serveur réel. Pour revenir à Mailpit : `kubectl delete secret smartcampus-mail` puis `kubectl rollout restart deployment/smartcampus`.

**5. Déployer**

```bash
kubectl apply -f k8s/
kubectl get pods -w
```

Le premier démarrage de l'API dure environ 40 secondes : un Pod à `0/1` pendant ce temps est normal.

**6. Ouvrir l'application**

```bash
kubectl port-forward svc/frontend 3000:80          # http://localhost:3000
kubectl port-forward svc/mailpit 8025:8025         # http://localhost:8025
```

N'oubliez pas d'arrêter `docker compose` avant, sinon le port 3000 est déjà pris.

### Vérifications

```bash
kubectl get pods
kubectl get svc
kubectl get endpoints api frontend mailpit smartcampus
```

Tous les Pods doivent être `1/1 Running`, et les `endpoints` renseignés.

### Essais de résilience

```bash
kubectl delete pod <nom-d-un-pod-smartcampus>               # auto-réparation
kubectl scale deployment/smartcampus --replicas=5           # puis --replicas=3
kubectl set image deployment/smartcampus smartcampus=smartcampus:3.2
kubectl rollout status deployment/smartcampus
kubectl rollout history deployment/smartcampus
kubectl rollout undo deployment/smartcampus                 # retour à la version précédente
```

### Modifier la configuration

Modifier une `ConfigMap` ne change pas les variables d'un Pod déjà démarré :

```bash
kubectl apply -f k8s/configmap.yaml
kubectl rollout restart deployment/smartcampus
```

### Problème propre aux répliques : les e-mails en double

Les notifications sont envoyées par une tâche planifiée qui s'exécute dans chaque Pod. Pour qu'un même e-mail ne parte pas plusieurs fois, la ligne de la notification est verrouillée pendant l'envoi (`findByIdForUpdate`, verrou pessimiste). Le Pod le plus lent voit la notification déjà envoyée et s'arrête.

## 12. Sécurité

- **Jamais de secret dans Git** : `.env` est ignoré, la clé JWT et les identifiants d'e-mail sont créés dans le cluster avec `kubectl`. Le fichier `k8s/secret.yaml` ne contient que des valeurs fictives de TP.
- **Mots de passe** hachés avec BCrypt, 8 caractères minimum.
- **Jetons** signés (JWT), durée de vie de 24 heures, rôle porté par le jeton.
- **Droits côté serveur** : toute route sensible vérifie le rôle (403 si refusé, 401 sans jeton valide).
- **Comptes** : créés par l'administrateur uniquement, un compte désactivé ne peut plus se connecter, un administrateur ne peut ni se désactiver lui-même ni attribuer le rôle ADMIN depuis l'interface de gestion.
- **Réinitialisation du mot de passe** : réponse identique que le compte existe ou non, jeton aléatoire dont seul le hash est stocké, durée de validité limitée, usage unique.
- **Captures et rapports** : ne jamais y montrer de mot de passe, de jeton ou de contenu du `.env`.

## 13. Organisation de l'équipe

| Membre | Périmètre applicatif | Périmètre DevOps |
|---|---|---|
| Douae LAHRIKI | Authentification, sécurité, administration des comptes | Kubernetes (`k8s/`) |
| Assia HOUBBADI | Salles, équipements, recherche, calendrier, incidents | Jenkins, Terraform, Ansible |
| Khadija LAMHAILIK | Réservations, stock, feedback, notifications, support | Docker, Docker Compose, PostgreSQL |

## 14. Limites et perspectives

| Axe | Amélioration prévue |
|---|---|
| Secrets | Sortir tous les secrets du dépôt, les renouveler et les gérer avec les credentials Jenkins. |
| Déclenchement | Passer de l'interrogation du dépôt à un webhook avec une adresse Jenkins joignable. |
| Kubernetes et pipeline | Valider les manifestes à chaque build, puis déployer les images du build avec `kubectl set image`, `rollout status` et un `rollout undo` automatique en cas d'échec. |
| Sondes de santé | Remplacer les sondes TCP par une sonde HTTP sur Spring Boot Actuator, autorisée dans la configuration de sécurité. |
| Qualité | Ajouter une analyse statique et un scan des images. |
| Images | Exécuter les conteneurs avec un utilisateur non administrateur. |
| Supervision | Collecter des métriques et des journaux avec des alertes. |
| Durée des tests | Réduire le temps de l'étape de test (environ 10 minutes). |

---

*Projet réalisé à l'ENSA Khouribga, Université Sultan Moulay Slimane. Rapport complet : voir le document LaTeX du projet.*