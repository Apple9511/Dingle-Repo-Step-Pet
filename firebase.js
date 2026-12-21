
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";


const firebaseConfig = {
  apiKey: "AIzaSyBOvIvi1vMdAowvlwL0X1agkc2fP9pDFCw",
  authDomain: "virtual-pet-game-74e43.firebaseapp.com",
  projectId: "virtual-pet-game-74e43",
  storageBucket: "virtual-pet-game-74e43.firebasestorage.app",
  messagingSenderId: "767550018253",
  appId: "1:767550018253:web:38639066c791fe9a124f84",
  measurementId: "G-FKNJP9YB7W"
};

// Initialise Firebase
const app = initializeApp(firebaseConfig);

// Initialise authentication
export const auth = getAuth(app);

// Initialise database
export const db = getFirestore(app);