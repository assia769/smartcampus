// Pipeline CI/CD de SmartCampus
pipeline {
    // Exécuter sur n'importe quel agent disponible
    agent any

    // Un seul build à la fois
    options {
        disableConcurrentBuilds()
        timeout(time: 60, unit: 'MINUTES')
    }
    // Vérifier GitHub toutes les 2 minutes environ
    triggers { pollSCM('H/2 * * * *') }

    // Chaque build donne un numéro de version aux images
    environment {
        TAG = "${env.BUILD_NUMBER}"
    }

    stages {
        // 1. Récupérer le code depuis GitHub
        stage('Checkout') {
            steps { checkout scm }
        }

        // 2. Vérifier que les outils sont installés
        stage('Outils') {
            steps {
                sh 'docker version'
                sh 'terraform version'
                sh 'ansible-playbook --version'
                sh 'minikube version'
                sh 'kubectl version --client'
            }
        }

        // 3. Compiler le backend et créer le .jar (sans les tests)
        stage('Build') {
            steps { sh 'mvn -B clean package -DskipTests' }
        }

        // 4. Lancer les tests : un échec arrête le pipeline
        stage('Test') {
            steps { sh 'mvn -B test' }
            post {
                // Publier les résultats, même si un test échoue
                always {
                    junit allowEmptyResults: true, testResults: 'target/surefire-reports/*.xml'
                }
            }
        }

        // 5. Créer les images Docker du backend et du frontend
        stage('Docker build') {
            steps {
                sh 'docker build -t smartcampus:$TAG .'
                sh 'docker build -t smartcampus-frontend:$TAG ./frontend'
            }
        }

        // 6. Terraform démarre le cluster Kubernetes (Minikube)
        stage('Infrastructure') {
            steps {
                dir('infra/k8s') {
                    sh 'terraform fmt -check -diff'                  // format du code
                    sh 'terraform init -input=false'                 // préparation
                    sh 'terraform validate'                          // vérification
                    sh 'terraform apply -auto-approve -input=false'  // exécution
                }
            }
        }

        // 7. Ansible déploie l'application, Kubernetes crée les conteneurs
        stage('Deploiement Kubernetes') {
            steps {
                sh 'ansible-playbook -i localhost, infra/k8s/deploy.yml --syntax-check'
                sh 'ansible-playbook -i localhost, infra/k8s/deploy.yml'
            }
        }
    }

    post {
        // Conserver le .jar si tout a réussi
        success {
            archiveArtifacts artifacts: 'target/*.jar', fingerprint: true
        }
    }
}