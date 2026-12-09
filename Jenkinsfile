pipeline {
    agent any
    options { disableConcurrentBuilds() }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Prepare Docker Project Env') {
            steps {
                sh 'cp /var/jenkins_home/env-files/sibs-hris-client.env "$WORKSPACE/.env"'
            }
        }

        stage('Build and Deploy') {
            steps {
                // Keep the current release serving until the new build has passed validation.
                sh 'docker compose build --build-arg HRIS_BUILD_ID="$(git rev-parse --short=12 HEAD)-${BUILD_NUMBER}" web'
                sh 'docker compose up -d --no-build web'
            }
        }
    }

    post {
        always {
            sh 'rm -f "$WORKSPACE/.env"'
        }
    }
}