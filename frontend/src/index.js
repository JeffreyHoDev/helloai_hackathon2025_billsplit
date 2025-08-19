import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.scss'; // Changed from .css to .scss
import App from './App';
import reportWebVitals from './reportWebVitals';
import { initializeApp } from 'firebase/app'; // Import initializeApp

// Your web app's Firebase configuration
// REPLACE WITH YOUR ACTUAL CONFIGURATION FROM FIREBASE CONSOLE
const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
  authDomain: "subhadipmitra-pso.firebaseapp.com",
  projectId: "subhadipmitra-pso",
  storageBucket: "subhadipmitra-pso.firebasestorage.app",
  messagingSenderId: "945869404169",
  appId: "1:945869404169:web:4fdc4ea0a10af15497a0d8"
};

// Initialize Firebase
initializeApp(firebaseConfig);

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();