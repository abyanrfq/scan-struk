// lib/firebase.ts
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

// 🔥 PASTE CONFIG KAMU DI SINI 🔥
const firebaseConfig = {
  apiKey: "AIzaSyCLHx2QXHTd4wkRYB2cG_Cd5K0ugvZZ6dE",
  authDomain: "smartmoney-app-a48c1.firebaseapp.com",
  projectId: "smartmoney-app-a48c1",
  storageBucket: "smartmoney-app-a48c1.firebasestorage.app",
  messagingSenderId: "419097520562",
  appId: "1:419097520562:web:762491eace1c0320985cab"
  // measurementId tidak perlu untuk sekarang
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

