
import { auth, db } from "./firebase.js";

import {
  signInAnonymously,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  increment,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";


const stepCountDisplay = document.getElementById("stepCount");
const statusDisplay = document.getElementById("walkStatus");
const startButton = document.getElementById("startButton");
const stopButton = document.getElementById("stopButton");

let steps = 0;
let walking = false;
let gravity = 9.81;
let lastStepTime = 0;
let previousMotion = 0;
let wakeLock = null;

const STEP_THRESHOLD = 1.2;
const STEP_COOLDOWN = 350;


let playerId = null;
let petRef = null;


async function initialisePlayer() {
  try {
    const user = await new Promise((resolve, reject) => {
      const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
        if (currentUser) {
          unsubscribe();
          resolve(currentUser);
        } else {
          try {
            const result = await signInAnonymously(auth);
            unsubscribe();
            resolve(result.user);
          } catch (error) {
            unsubscribe();
            reject(error);
          }
        }
      });
    });

    playerId = user.uid;
    petRef = doc(db, "pets", playerId);

  const petSnapshot = await getDoc(petRef);

const defaults = {
  name: "Walker",
  species: "frog",
  fullness: 65,
  happiness: 75,
  coins: 30
};

// Preserve existing pet data, while filling in any missing fields.
await setDoc(petRef, {
  ...defaults,
  ...(petSnapshot.exists() ? petSnapshot.data() : {})
}, { merge: true });

// Listen for live changes from Firestore.
onSnapshot(petRef, (snapshot) => {
  if (!snapshot.exists()) {
    console.error("Pet document does not exist!");
    return;
  }

  const pet = snapshot.data();

  document.getElementById("mobileCoins").textContent =
    pet.coins ?? 0;

  // Update the name unless the visitor is currently typing.
  if (document.activeElement !== document.getElementById("petNameInput")) {
    document.getElementById("petNameInput").value =
      pet.name || "Walker";
  }

  console.log("Pet updated:", pet);
}, (error) => {
  console.error("Firestore listener error:", error);
  document.getElementById("playerStatus").textContent =
    "Firestore error: " + error.message;
});

document.getElementById("playerStatus").textContent =
  "Connected! Your pet is ready 🐸";

startButton.disabled = false;

  } catch (error) {
    console.error("Player setup failed:", error);

    document.getElementById("playerStatus").textContent =
      "Could not connect. Please refresh and try again.";
  }
}


async function savePetName() {
  if (!petRef) return;

  const nameInput = document.getElementById("petNameInput");
  const nameStatus = document.getElementById("nameStatus");

  const newName = nameInput.value.trim();

  if (!newName) {
    nameStatus.textContent = "Please enter a pet name!";
    return;
  }

  try {
    await updateDoc(petRef, {
      name: newName
    });

    nameStatus.textContent = "Pet name saved! 🐾";

  } catch (error) {
    console.error("Name update failed:", error);
    nameStatus.textContent = "Could not save your pet name.";
  }
}

document.getElementById("savePetName").addEventListener(
  "click",
  savePetName
);



startButton.disabled = true;

initialisePlayer();


function updateDisplay() {
  stepCountDisplay.textContent = steps;
}

function handleMotion(event) {
  if (!walking) return;

  const acceleration = event.acceleration;
  const accelerationWithGravity = event.accelerationIncludingGravity;

  let motion;

  if (
    acceleration &&
    acceleration.x !== null &&
    acceleration.y !== null &&
    acceleration.z !== null
  ) {
    motion = Math.sqrt(
      acceleration.x ** 2 +
      acceleration.y ** 2 +
      acceleration.z ** 2
    );
  } else if (
    accelerationWithGravity &&
    accelerationWithGravity.x !== null &&
    accelerationWithGravity.y !== null &&
    accelerationWithGravity.z !== null
  ) {
    const magnitude = Math.sqrt(
      accelerationWithGravity.x ** 2 +
      accelerationWithGravity.y ** 2 +
      accelerationWithGravity.z ** 2
    );

    gravity = gravity * 0.9 + magnitude * 0.1;
    motion = Math.abs(magnitude - gravity);
  } else {
    return;
  }

  const now = Date.now();

  if (
    motion > STEP_THRESHOLD &&
    previousMotion <= STEP_THRESHOLD &&
    now - lastStepTime > STEP_COOLDOWN
  ) {
    steps++;
    lastStepTime = now;
    updateDisplay();

    if (steps % 100 === 0) {
        awardCoins();
    }
  }

  previousMotion = motion;
}

async function startWalking() {
  if (walking) return;
  if (
    typeof DeviceMotionEvent !== "undefined" &&
    typeof DeviceMotionEvent.requestPermission === "function"
  ) {
    try {
      const permission = await DeviceMotionEvent.requestPermission();

      if (permission !== "granted") {
        statusDisplay.textContent =
          "Motion permission was not granted.";
        return;
      }
    } catch (error) {
      statusDisplay.textContent =
        "Could not access motion sensors.";
      return;
    }
  }

  if (!("DeviceMotionEvent" in window)) {
    statusDisplay.textContent =
      "Your browser does not support motion detection.";
    return;
  }

  walking = true;
  previousMotion = 0;
  lastStepTime = 0;

  window.addEventListener("devicemotion", handleMotion);

  // Keep the screen awake where supported.
  try {
    if ("wakeLock" in navigator) {
      wakeLock = await navigator.wakeLock.request("screen");
    }
  } catch (error) {
    console.log("Screen wake lock unavailable.");
  }

  statusDisplay.textContent = "Walking in progress!";
  startButton.disabled = true;
  stopButton.disabled = false;
}

function stopWalking() {
  walking = false;

  window.removeEventListener("devicemotion", handleMotion);

  if (wakeLock) {
    wakeLock.release();
    wakeLock = null;
  }

  statusDisplay.textContent = "Walking paused.";
  startButton.disabled = false;
  stopButton.disabled = true;
}


async function awardCoins() {
  if (!petRef) return;

  try {
    await updateDoc(petRef, {
      coins: increment(10)
    });

    statusDisplay.textContent =
      "🎉 100 steps completed! You earned 10 coins!";

  } catch (error) {
    console.error("Could not award coins:", error);
    statusDisplay.textContent =
      "Could not save your reward: " + error.message;
  }
}


startButton.addEventListener("click", startWalking);
stopButton.addEventListener("click", stopWalking);

updateDisplay();
