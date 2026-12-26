"use client";

import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { getAuth, setPersistence, inMemoryPersistence, Auth } from "firebase/auth";

const clientConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyA3PZ3oRrPzEJCVIvLF6sQpbY3OuFDaEw8",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "thuystalk.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "thuystalk",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "thuystalk.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "767228711805",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:767228711805:web:1e25ade86083436aeef214",
};

export function getFirebaseClientApp(): FirebaseApp {
  return getApps().length ? getApp() : initializeApp(clientConfig);
}

/**
 * SEC-20: Use inMemoryPersistence on the client so tokens are never cached
 * in plaintext localStorage; real persistence relies on the HttpOnly server session cookie.
 */
export async function getFirebaseClientAuth(): Promise<Auth> {
  const app = getFirebaseClientApp();
  const auth = getAuth(app);
  await setPersistence(auth, inMemoryPersistence);
  return auth;
}
