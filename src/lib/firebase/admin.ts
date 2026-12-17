import type { App } from 'firebase-admin/app';
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { Storage } from 'firebase-admin/storage';

let adminApp: App | undefined;
let firestoreConfigured = false;

/* eslint-disable @typescript-eslint/no-require-imports */
function loadAppModule(): typeof import('firebase-admin/app') {
  return require('firebase-admin/app');
}

function getAdminApp(): App {
  if (adminApp) return adminApp;

  const { initializeApp, getApps, cert } = loadAppModule();
  if (getApps().length > 0) {
    adminApp = getApps()[0];
    return adminApp;
  }

  const projectId = (
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'paris-cafe-madikeri'
  ).trim();
  const storageBucket = (
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'paris-cafe-madikeri.appspot.com'
  ).trim();
  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

  if (serviceAccountRaw) {
    const cleanedRaw = serviceAccountRaw.trim().replace(/^(['"])([\s\S]*)\1$/, '$2');
    const serviceAccount = JSON.parse(cleanedRaw);
    if (typeof serviceAccount.private_key === 'string') {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }
    adminApp = initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.project_id || projectId,
      storageBucket,
    });
  } else {
    // Emulator mode or ADC
    adminApp = initializeApp({
      projectId,
      storageBucket,
    });
  }

  return adminApp;
}

export function getAdminAuth(): Auth {
  const { getAuth } = require('firebase-admin/auth') as typeof import('firebase-admin/auth');
  return getAuth(getAdminApp());
}

export function getAdminDb(): Firestore {
  const { getFirestore } =
    require('firebase-admin/firestore') as typeof import('firebase-admin/firestore');
  const db = getFirestore(getAdminApp());
  if (!firestoreConfigured) {
    firestoreConfigured = true;
    try {
      db.settings({ ignoreUndefinedProperties: true });
    } catch {
      // Already initialized in hot reload
    }
  }
  return db;
}

export function getAdminStorage(): Storage {
  const { getStorage } =
    require('firebase-admin/storage') as typeof import('firebase-admin/storage');
  return getStorage(getAdminApp());
}
