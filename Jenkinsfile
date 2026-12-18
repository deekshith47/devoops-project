pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }

    stage('Build Docker image') {
      steps {
        script {
          withCredentials([usernamePassword(
            credentialsId: 'dockerhub-credentials',
            usernameVariable: 'DOCKERHUB_USERNAME',
            passwordVariable: 'DOCKERHUB_TOKEN'
          )]) {
            sh '''
              set -eu
              echo "$DOCKERHUB_TOKEN" | docker login --username "$DOCKERHUB_USERNAME" --password-stdin
              docker build --pull \
                --tag "$DOCKERHUB_USERNAME/smart-parking:$BUILD_NUMBER" \
                --tag "$DOCKERHUB_USERNAME/smart-parking:latest" .
              docker push "$DOCKERHUB_USERNAME/smart-parking:$BUILD_NUMBER"
              docker push "$DOCKERHUB_USERNAME/smart-parking:latest"
              docker logout
            '''
          }
        }
      }
    }
  }

  post {
    always {
      sh 'docker image prune -f || true'
    }
  }
}
