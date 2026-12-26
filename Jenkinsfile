pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        timeout(time: 45, unit: 'MINUTES')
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
                retry(5) {
                    sh '''
                        for img in eclipse-temurin:17-jre node:22-alpine nginx:alpine; do
                            docker image inspect $img > /dev/null 2>&1 || docker pull $img
                        done
                        docker build -t smartcampus:$TAG .
                        docker build -t smartcampus-frontend:$TAG ./frontend
                    '''
                }
            }
        }

        stage('Infrastructure Terraform') {
            steps {
                dir('infra/app') {
                    sh 'terraform fmt -diff'
                    sh '''
                        CACHE=$WORKSPACE/infra/tp7-ansible/terraform/.terraform/providers
                        if [ -d $CACHE/registry.terraform.io/kreuzwerker/docker/3.9.0 ]; then
                            terraform init -input=false -plugin-dir=$CACHE
                        else
                            terraform init -input=false
                        fi
                    '''
                    sh 'terraform validate'
                    sh 'terraform apply -auto-approve -input=false -var tag=$TAG'
                }
            }
        }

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