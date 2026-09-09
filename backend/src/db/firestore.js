const admin = require('firebase-admin');

let app;

function getFirebaseApp() {
  if (app) return app;

  const projectId = process.env.FIREBASE_PROJECT_ID || 'pulse-dev';

  if (process.env.FIRESTORE_EMULATOR_HOST) {
    // Emulator: no real credentials needed.
    app = admin.initializeApp({ projectId });
  } else if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    app = admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId,
    });
  } else {
    // Falls back to GOOGLE_APPLICATION_CREDENTIALS / default ADC, e.g. on GCP infra.
    app = admin.initializeApp({ projectId });
  }

  return app;
}

function getDb() {
  getFirebaseApp();
  return admin.firestore();
}

module.exports = { admin, getFirebaseApp, getDb };
