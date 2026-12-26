pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        timeout(time: 30, unit: 'MINUTES')
    }

    triggers { pollSCM('H/2 * * * *') }

    environment {
        TAG = "${env.BUILD_NUMBER}"
    }

    stages {
        stage('Checkout') {
            steps { checkout scm }
        }
        stage('Build') {
            steps { sh 'mvn -B clean package -DskipTests' }
        }
        stage('Test') {
            steps { sh 'mvn -B test' }
            post {
                always {
                    junit allowEmptyResults: true, testResults: 'target/surefire-reports/*.xml'
                }
            }
        }
        stage('Docker build') {
            steps {
                sh 'docker build -t smartcampus:$TAG .'
                sh 'docker build -t smartcampus-frontend:$TAG ./frontend'
            }
        }
        // Terraform cree le reseau, le volume et les 3 conteneurs
        stage('Infrastructure Terraform') {
            steps {
                dir('infra/app') {
                    sh 'terraform fmt -diff'
                    sh 'terraform init -input=false'
                    sh 'terraform validate'
                    sh 'terraform apply -auto-approve -input=false -var tag=$TAG'
                }
            }
        }
        // Ansible verifie que l'application repond
        stage('Verification Ansible') {
            steps {
                sh 'ansible-playbook -i localhost, infra/app/verify.yml'
            }
        }
    }

    post {
        success {
            archiveArtifacts artifacts: 'target/*.jar', fingerprint: true
        }
    }
}