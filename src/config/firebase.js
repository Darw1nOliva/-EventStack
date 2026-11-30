import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  inMemoryPersistence,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// 1. Instancia Principal
const primaryApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(primaryApp);
export const db = getFirestore(primaryApp);
export const storage = getStorage(primaryApp);

setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.error('Error configurando persistencia principal:', err);
});

// 2. Firebase App Check (Protección anti-abuso a nivel de API Firestore/Storage)
const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_V3_SITE_KEY;
if (typeof window !== 'undefined' && recaptchaSiteKey) {
  try {
    initializeAppCheck(primaryApp, {
      provider: new ReCaptchaV3Provider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn('App Check no pudo inicializarse:', err);
  }
}

// 3. Instancia Secundaria (Exclusiva para alta de equipo sin cerrar sesión del Super Admin)
const secondaryAppName = 'SecondaryWorkerApp';
const existingSecondaryApp = getApps().find((app) => app.name === secondaryAppName);
const secondaryApp = existingSecondaryApp || initializeApp(firebaseConfig, secondaryAppName);

export const secondaryAuth = getAuth(secondaryApp);

setPersistence(secondaryAuth, inMemoryPersistence).catch((err) => {
  console.error('Error configurando persistencia secundaria:', err);
});
