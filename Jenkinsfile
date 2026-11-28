// Jenkins runs on localhost, so GitHub can't push webhooks to it: poll main every ~5 minutes instead.
properties([pipelineTriggers([pollSCM('H/5 * * * *')])])

node {
  stage('SCM') {
    checkout scm
  }
  stage('Test and coverage') {
    // Node lives in the Jenkins home (the container image has none); writes coverage/lcov.info for Sonar.
    withEnv(['PATH+NODE=/var/jenkins_home/tools/node/bin']) {
      sh 'npm ci --ignore-scripts'
      sh 'npm run coverage'
    }
  }
  stage('SonarQube Analysis') {
    def scannerHome = tool 'SonarScanner';
    withSonarQubeEnv() {
      sh "${scannerHome}/bin/sonar-scanner"
    }
  }
}
