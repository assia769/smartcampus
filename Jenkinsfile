pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        timeout(time: 60, unit: 'MINUTES')
    }

    triggers { pollSCM('H/2 * * * *') }

    parameters {
        booleanParam(name: 'STRICT', defaultValue: false,
                     description: 'Bloquer le pipeline si un scan trouve un problème')
    }

    environment {
        TAG      = "${env.BUILD_NUMBER}"
        GATE     = "${params.STRICT ? '1' : '0'}"
        GITLEAKS = 'ghcr.io/gitleaks/gitleaks:v8.28.0'
        SEMGREP  = 'semgrep/semgrep:1.130.0'
        TRIVY    = 'aquasec/trivy:0.77.0'
        ZAP      = 'zaproxy/zap-stable:2.16.1'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                sh 'rm -rf reports && mkdir -p reports/zap "$HOME/.cache/trivy" && chmod 777 reports/zap'
            }
        }

        stage('Secrets (Gitleaks)') {
            steps {
                sh '''
                    docker run --rm -u $(id -u):$(id -g) -v "$WORKSPACE:/src" $GITLEAKS \
                        git /src --redact --exit-code $GATE \
                        --report-format json --report-path /src/reports/gitleaks.json
                '''
            }
        }

        stage('Build et tests') {
            steps { sh 'mvn -B clean verify' }
            post {
                always {
                    junit allowEmptyResults: true, testResults: 'target/surefire-reports/*.xml'
                }
            }
        }

        stage('SAST (Semgrep)') {
            steps {
                sh '''
                    STRICT_FLAG=""
                    if [ "$GATE" = "1" ]; then STRICT_FLAG="--error"; fi
                    docker run --rm -u $(id -u):$(id -g) -e HOME=/tmp -v "$WORKSPACE:/src" $SEMGREP \
                        semgrep scan --config p/java --config p/typescript --config p/react \
                        --severity ERROR $STRICT_FLAG \
                        --json --output /src/reports/semgrep.json /src/src /src/frontend/src
                '''
            }
        }

        stage('SCA et IaC (Trivy)') {
            steps {
                sh '''
                    T="docker run --rm -u $(id -u):$(id -g) -v $WORKSPACE:/src -v $HOME/.cache/trivy:/cache $TRIVY --cache-dir /cache"
                    OPTS="--severity HIGH,CRITICAL --exit-code $GATE"
                    $T rootfs $OPTS --scanners vuln --ignore-unfixed -o /src/reports/sca-backend.txt /src/target
                    $T fs $OPTS --scanners vuln --ignore-unfixed -o /src/reports/sca-frontend.txt /src/frontend
                    $T config $OPTS --skip-dirs "**/.terraform" -o /src/reports/iac.txt /src
                '''
            }
        }

        stage('Docker build') {
            steps {
                retry(3) {
                    sh '''
                        docker build --pull -t smartcampus:$TAG .
                        docker build --pull -t smartcampus-frontend:$TAG ./frontend
                    '''
                }
            }
        }

        stage('Scan des images (Trivy)') {
            steps {
                sh '''
                    for img in smartcampus smartcampus-frontend; do
                        docker run --rm -u $(id -u):$(id -g) \
                            --group-add $(stat -c %g /var/run/docker.sock) \
                            -v /var/run/docker.sock:/var/run/docker.sock \
                            -v "$HOME/.cache/trivy:/cache" -v "$WORKSPACE/reports:/reports" \
                            $TRIVY --cache-dir /cache image --scanners vuln \
                            --severity HIGH,CRITICAL --ignore-unfixed --exit-code $GATE \
                            -o /reports/image-$img.txt $img:$TAG
                    done
                '''
            }
        }

        stage('Infrastructure Terraform') {
            steps {
                withCredentials([
                    string(credentialsId: 'db-password', variable: 'TF_VAR_db_password'),
                    string(credentialsId: 'jwt-secret', variable: 'TF_VAR_jwt_secret')
                ]) {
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
        }

        stage('Verification Ansible') {
            steps { sh 'ansible-playbook -i localhost, infra/app/verify.yml' }
        }

        stage('DAST (OWASP ZAP)') {
            steps {
                sh '''
                    IGNORE="-I"
                    if [ "$GATE" = "1" ]; then IGNORE=""; fi
                    docker run --rm --network host -v "$WORKSPACE/reports/zap:/zap/wrk" $ZAP \
                        zap-baseline.py -t http://localhost:3001 -r zap.html $IGNORE
                '''
            }
        }
    }

    post {
        always {
            archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true
        }
        success {
            archiveArtifacts artifacts: 'target/*.jar', fingerprint: true
        }
    }
}