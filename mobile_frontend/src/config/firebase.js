
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

// Your web app's Firebase configuration
// REPLACE WITH YOUR ACTUAL CONFIGURATION FROM FIREBASE CONSOLE
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY, // Replace with your actual API key
  authDomain: "subhadipmitra-pso.firebaseapp.com",
  projectId: "subhadipmitra-pso",
  storageBucket: "subhadipmitra-pso.firebasestorage.app",
  messagingSenderId: "945869404169",
  appId: "1:945869404169:web:4fdc4ea0a10af15497a0d8"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

export { auth };
