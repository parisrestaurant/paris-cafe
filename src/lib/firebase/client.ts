'use client';

import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, Auth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  connectFirestoreEmulator,
  Firestore,
} from 'firebase/firestore';
import { getStorage, connectStorageEmulator, FirebaseStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'demo-api-key',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'paris-cafe-madikeri.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'paris-cafe-madikeri',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'paris-cafe-madikeri.appspot.com',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '123456789012',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:123456789012:web:abcdef123456',
};

const useEmulator = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR === 'true';

let appInstance: FirebaseApp | undefined;
let authInstance: Auth | undefined;
let dbInstance: Firestore | undefined;
let storageInstance: FirebaseStorage | undefined;
let emulatorsConnected = false;

function ensureInitialized() {
  if (!appInstance) {
    appInstance = getApps().length ? getApp() : initializeApp(firebaseConfig);
  }
  if (!authInstance) {
    authInstance = getAuth(appInstance);
  }
  if (!dbInstance) {
    try {
      dbInstance = initializeFirestore(appInstance, {
        experimentalAutoDetectLongPolling: true,
      });
    } catch {
      dbInstance = getFirestore(appInstance);
    }
  }
  if (!storageInstance) {
    storageInstance = getStorage(appInstance);
  }
  if (useEmulator && !emulatorsConnected && typeof window !== 'undefined') {
    emulatorsConnected = true;
    try {
      connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', { disableWarnings: true });
    } catch {
      // Already connected
    }
    try {
      connectFirestoreEmulator(dbInstance, '127.0.0.1', 8080);
    } catch {
      // Already connected
    }
    try {
      connectStorageEmulator(storageInstance, '127.0.0.1', 9199);
    } catch {
      // Already connected
    }
  }
}

export function getClientAuth(): Auth {
  ensureInitialized();
  return authInstance!;
}

export function getClientDb(): Firestore {
  ensureInitialized();
  return dbInstance!;
}

export function getClientStorage(): FirebaseStorage {
  ensureInitialized();
  return storageInstance!;
}

export function isEmulatorMode(): boolean {
  return useEmulator;
}
