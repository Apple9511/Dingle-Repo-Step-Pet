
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
  onSnapshot,
  runTransaction
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ------------------------------------
// HTML ELEMENTS
// ------------------------------------

const stepCountDisplay = document.getElementById("stepCount");
const statusDisplay = document.getElementById("walkStatus");
const startButton = document.getElementById("startButton");
const stopButton = document.getElementById("stopButton");

const playerStatus = document.getElementById("playerStatus");
const mobileCoins = document.getElementById("mobileCoins");
const petNameInput = document.getElementById("petNameInput");
const nameStatus = document.getElementById("nameStatus");

const fullnessBar = document.getElementById("fullnessBar");
const fullnessValue = document.getElementById("fullnessValue");
const happinessBar = document.getElementById("happinessBar");
const happinessValue = document.getElementById("happinessValue");

const shopMessage = document.getElementById("shopMessage");
const foodButtons = document.querySelectorAll(".food-item");

// ------------------------------------
// GAME SETTINGS
// ------------------------------------

const foodData = {
  apple: {
    name: "Apple",
    cost: 5,
    fullness: 15,
    happiness: 0
  },
  meal: {
    name: "Big Meal",
    cost: 10,
    fullness: 30,
    happiness: 5
  },
  treat: {
    name: "Treat",
    cost: 8,
    fullness: 5,
    happiness: 15
  }
};

function clamp(value) {
  return Math.max(0, Math.min(100, Number(value) || 0));
}

// ------------------------------------
// PLAYER AND WALKING VARIABLES
// ------------------------------------

let playerId = null;
let petRef = null;
let petReady = false;

let steps = 0;
let walking = false;
let gravity = 9.81;
let lastStepTime = 0;
let previousMotion = 0;
let wakeLock = null;

const STEP_THRESHOLD = 1.2;
const STEP_COOLDOWN = 350;

// ------------------------------------
// DISPLAY PET DATA
// ------------------------------------

function renderPet(pet) {
  const coins = Number(pet.coins) || 0;
  const fullness = clamp(pet.fullness);
  const happiness = clamp(pet.happiness);

  mobileCoins.textContent = coins;

  fullnessBar.style.width = fullness + "%";
  fullnessValue.textContent = fullness + "%";

  happinessBar.style.width = happiness + "%";
  happinessValue.textContent = happiness + "%";

  if (document.activeElement !== petNameInput) {
    petNameInput.value = pet.name || "Walker";
  }

  // Disable foods the player cannot afford.
  foodButtons.forEach((button) => {
    const food = foodData[button.dataset.food];

    button.disabled = !food || coins < food.cost;
  });
}

// ------------------------------------
// CONNECT PLAYER TO FIREBASE
// ------------------------------------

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

    await setDoc(
      petRef,
      {
        ...defaults,
        ...(petSnapshot.exists() ? petSnapshot.data() : {})
      },
      { merge: true }
    );

    // Listen for changes to this pet.
    onSnapshot(
      petRef,
      (snapshot) => {
        if (!snapshot.exists()) return;

        renderPet(snapshot.data());
      },
      (error) => {
        console.error("Firestore listener error:", error);
        playerStatus.textContent = "Firebase error: " + error.message;
      }
    );

    petReady = true;

    playerStatus.textContent =
      "Connected! Your pet is ready 🐸";

    startButton.disabled = false;

  } catch (error) {
    console.error("Player setup failed:", error);

    playerStatus.textContent =
      "Could not connect. Please refresh and try again.";
  }
}

// ------------------------------------
// SAVE PET NAME
// ------------------------------------

async function savePetName() {
  if (!petRef || !petReady) return;

  const newName = petNameInput.value.trim();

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

// ------------------------------------
// MOBILE FOOD SHOP
// ------------------------------------

async function feedPet(foodType) {
  if (!petRef || !petReady) return;

  const food = foodData[foodType];

  if (!food) return;

  try {
    shopMessage.textContent = "Preparing " + food.name + "...";

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(petRef);

      if (!snapshot.exists()) {
        throw new Error("Pet not found.");
      }

      const pet = snapshot.data();
      const coins = Number(pet.coins) || 0;

      if (coins < food.cost) {
        throw new Error("Not enough coins!");
      }

      transaction.update(petRef, {
        coins: coins - food.cost,

        fullness: clamp(
          (Number(pet.fullness) || 0) + food.fullness
        ),

        happiness: clamp(
          (Number(pet.happiness) || 0) + food.happiness
        )
      });
    });

    shopMessage.textContent =
      "Yum! Your pet enjoyed the " + food.name + "!";

  } catch (error) {
    console.error("Shop purchase failed:", error);

    shopMessage.textContent =
      error.message || "Couldn't buy that food.";
  }
}

foodButtons.forEach((button) => {
  button.addEventListener("click", () => {
    feedPet(button.dataset.food);
  });
});

// ------------------------------------
// STEP COUNTER
// ------------------------------------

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

// ------------------------------------
// AWARD WALKING COINS
// ------------------------------------

async function awardCoins() {
  if (!petRef || !petReady) return;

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

// ------------------------------------
// START AND STOP WALKING
// ------------------------------------

async function startWalking() {
  if (walking) return;

  if (
    typeof DeviceMotionEvent !== "undefined" &&
    typeof DeviceMotionEvent.requestPermission === "function"
  ) {
    try {
      const permission =
        await DeviceMotionEvent.requestPermission();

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

  statusDisplay.textContent = "Walking paused!";
  startButton.disabled = false;
  stopButton.disabled = true;
}

// ------------------------------------
// INITIALISE
// ------------------------------------

startButton.disabled = true;

startButton.addEventListener("click", startWalking);
stopButton.addEventListener("click", stopWalking);

updateDisplay();
initialisePlayer();
