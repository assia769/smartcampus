
pipeline {
    agent any

    environment {
        TAG = "${env.BUILD_NUMBER}"
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Build') {
            steps {
                sh 'mvn -B clean package -DskipTests'
            }
        }

        stage('Test') {
            steps {
                sh 'mvn -B test'
            }
            post {
                always {
                    junit allowEmptyResults: true,
                          testResults: 'target/surefire-reports/*.xml'
                }
            }
        }

        stage('Docker build') {
            steps {
                sh "docker build -t smartcampus:${TAG} ."
                sh "docker build -t smartcampus-frontend:${TAG} ./frontend"
            }
        }

        stage('Infrastructure') {
            steps {
                dir('infra/tp7-ansible/terraform') {
                    sh 'terraform init -input=false'
                    sh 'terraform apply -auto-approve -input=false'

                    sh 'mkdir -p ../ansible/inventaire'
                    sh 'terraform output -raw inventaire > ../ansible/inventaire/hosts.ini'
                    sh 'cp ../ansible/inventaire/hosts.ini /mnt/e/telechargement/smartCampus/infra/tp7-ansible/ansible/inventaire/hosts.ini || echo "Copie vers E: impossible"'
                }
            }
        }

        stage('Configuration Ansible') {
            steps {
                dir('infra/tp7-ansible/ansible') {
                    withCredentials([
                        sshUserPrivateKey(
                            credentialsId: 'smartcampus-ssh',
                            keyFileVariable: 'ANSIBLE_PRIVATE_KEY_FILE'
                        ),
                        file(
                            credentialsId: 'vault-pass',
                            variable: 'ANSIBLE_VAULT_PASSWORD_FILE'
                        )
                    ]) {
                        sh 'ansible-playbook site.yml --syntax-check'
                        sh 'ansible-lint site.yml'
                        sh 'ansible-playbook site.yml'
                    }
                }
            }
        }
    }

    post {
        success {
            archiveArtifacts artifacts: 'target/*.jar',
                             fingerprint: true
        }
    }
}
