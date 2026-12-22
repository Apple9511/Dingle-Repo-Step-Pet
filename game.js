
import { auth, db } from "./firebase.js";

import {
    onAuthStateChanged,
    signInAnonymously
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
    doc,
    getDoc,
    setDoc,
    updateDoc,
    onSnapshot,
    runTransaction,
    collection,
    query,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ------------------------------------
// GAME SETTINGS
// ------------------------------------

const defaultPet = {
    name: "An Phiast",
    species: "frog",
    fullness: 65,
    happiness: 75,
    coins: 30
};

const petGifs = {
    frog: "assets/pets/PhiastIdle.gif",
    cat: "images/cat.gif",
    dog: "images/dog.gif",
    rabbit: "images/rabbit.gif"
};

function updatePetSprite(species) {
    const petImage = document.getElementById("petImage");

    if (!petImage) return;

    petImage.src = petGifs[species] || petGifs.frog;
}

const speciesData = {
    frog: {
        emoji: "🐸",
        description: "A happy little frog!"
    },
    cat: {
        emoji: "🐱",
        description: "A curious little cat!"
    },
    dog: {
        emoji: "🐶",
        description: "Your loyal little dog!"
    },
    rabbit: {
        emoji: "🐰",
        description: "A fluffy little rabbit!"
    }
};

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

// ------------------------------------
// HTML ELEMENTS
// ------------------------------------

const petName = document.getElementById("petName");
const petSpecies = document.getElementById("petSpecies");
const petSprite = document.getElementById("petSprite");
const petMessage = document.getElementById("petMessage");

const coinBalance = document.getElementById("coinBalance");

const fullnessBar = document.getElementById("fullnessBar");
const fullnessValue = document.getElementById("fullnessValue");

const happinessBar = document.getElementById("happinessBar");
const happinessValue = document.getElementById("happinessValue");

const connectionStatus =
    document.getElementById("connectionStatus");

const gameMessage =
    document.getElementById("gameMessage");

const petForm = document.getElementById("petForm");

const petNameInput =
    document.getElementById("petNameInput");

const speciesSelect =
    document.getElementById("speciesSelect");

const resetButton =
    document.getElementById("resetButton");

const foodButtons =
    document.querySelectorAll(".food-item");

// ------------------------------------
// GAME VARIABLES
// ------------------------------------

let currentUser = null;
let petReference = null;
let unsubscribePet = null;
let petReady = false;

// ------------------------------------
// HELPER FUNCTIONS
// ------------------------------------

function showMessage(message) {
    gameMessage.textContent = message;
}

function clamp(value) {
    return Math.max(0, Math.min(100, value));
}

// ------------------------------------
// CREATE OR LOAD PET
// ------------------------------------

async function initialisePet(user) {

    currentUser = user;

    petReference = doc(db, "pets", user.uid);

    connectionStatus.textContent = "Connecting...";

    try {

        const petSnapshot = await getDoc(petReference);

        if (!petSnapshot.exists()) {

            await setDoc(petReference, {
                ...defaultPet,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            showMessage("Your new pet has arrived!");

        }

        // Listen for changes in Firebase

        if (unsubscribePet) {
            unsubscribePet();
        }

        unsubscribePet = onSnapshot(
            petReference,

            (snapshot) => {

                if (snapshot.exists()) {

                    renderPet(snapshot.data());

                    connectionStatus.textContent =
                        "● Connected";

                    petReady = true;

                }

            },

            (error) => {

                console.error("Firebase error:", error);

                connectionStatus.textContent =
                    "Connection error";

                showMessage(
                    "Couldn't load your pet. Check your connection."
                );

            }
        );

    } catch (error) {

        console.error(error);

        connectionStatus.textContent = "Error";

        showMessage(
            "Something went wrong connecting to Firebase."
        );

    }
}

// ------------------------------------
// DISPLAY PET
// ------------------------------------

function renderPet(pet) {

    petName.textContent = pet.name;

    petSpecies.textContent =
        speciesData[pet.species]?.description ||
        "Your little companion";

    // Display the animated GIF instead of the emoji
    updatePetSprite(pet.species);

    coinBalance.textContent = pet.coins;

    const fullness = clamp(pet.fullness);
    const happiness = clamp(pet.happiness);

    fullnessBar.style.width = fullness + "%";
    fullnessValue.textContent = fullness + "%";

    happinessBar.style.width = happiness + "%";
    happinessValue.textContent = happiness + "%";

    petNameInput.value = pet.name;
    speciesSelect.value = pet.species;

    if (fullness < 25) {
        petMessage.textContent =
            "I'm hungry! Can I have some food?";
    } else if (happiness < 25) {
        petMessage.textContent =
            "I'm feeling a little sad...";
    } else {
        petMessage.textContent =
            "Hello! I'm so happy to see you!";
    }

    foodButtons.forEach((button) => {
        const food = foodData[button.dataset.food];
        button.disabled = !food || pet.coins < food.cost;
    });
}

// ------------------------------------
// FEED PET
// ------------------------------------

async function feedPet(foodType) {

    if (!currentUser || !petReady) {
        return;
    }

    const food = foodData[foodType];

    if (!food) {
        return;
    }

    try {

        showMessage("Preparing " + food.name + "...");

        await runTransaction(db, async (transaction) => {

            const snapshot =
                await transaction.get(petReference);

            if (!snapshot.exists()) {
                throw new Error("Pet not found.");
            }

            const pet = snapshot.data();

            if (pet.coins < food.cost) {
                throw new Error("Not enough coins!");
            }

            transaction.update(petReference, {

                coins: pet.coins - food.cost,

                fullness: clamp(
                    pet.fullness + food.fullness
                ),

                happiness: clamp(
                    pet.happiness + food.happiness
                ),

                updatedAt: serverTimestamp()

            });

        });

        showMessage(
            "Yum! Your pet enjoyed the " +
            food.name + "!"
        );

    } catch (error) {

        console.error(error);

        showMessage(
            error.message || "Couldn't feed your pet."
        );

    }

}

// ------------------------------------
// FOOD SHOP BUTTONS
// ------------------------------------

foodButtons.forEach((button) => {

    button.addEventListener("click", () => {

        const foodType = button.dataset.food;

        feedPet(foodType);

    });

});

// ------------------------------------
// CHANGE PET PROFILE
// ------------------------------------

petForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    if (!currentUser || !petReady) {
        return;
    }

    const newName = petNameInput.value.trim();

    const newSpecies = speciesSelect.value;

    if (!newName) {
        showMessage("Please enter a pet name!");
        return;
    }

    if (!speciesData[newSpecies]) {
        showMessage("Please choose a valid species.");
        return;
    }

    try {

        await updateDoc(petReference, {

            name: newName,
            species: newSpecies,
            updatedAt: serverTimestamp()

        });

        showMessage(
            "Your pet's profile has been updated!"
        );

    } catch (error) {

        console.error(error);

        showMessage("Couldn't update your pet.");

    }

});

// ------------------------------------
// RESET DEMO PET
// ------------------------------------

resetButton.addEventListener("click", async () => {

    if (!currentUser || !petReady) {
        return;
    }

    const confirmed = confirm(
        "Are you sure you want to reset your pet?"
    );

    if (!confirmed) {
        return;
    }

    try {

        await setDoc(petReference, {

            ...defaultPet,

            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()

        });

        showMessage("Your pet has been reset!");

    } catch (error) {

        console.error(error);

        showMessage("Couldn't reset your pet.");

    }

});

// ------------------------------------
// FIREBASE AUTHENTICATION
// ------------------------------------

onAuthStateChanged(auth, async (user) => {

    if (user) {

        await initialisePet(user);
        startLeaderboard();

    } else {

        try {

            await signInAnonymously(auth);

        } catch (error) {

            console.error(error);

            connectionStatus.textContent =
                "Authentication error";

            showMessage(
                "Couldn't connect. Check Firebase authentication settings."
            );

        }

    }

});


const petEmojis = {
  frog: "🐸",
  cat: "🐱",
  dog: "🐶",
  rabbit: "🐰"
};

function startLeaderboard() {

    console.log("Leaderboard function started!");
  const leaderboardList =
    document.getElementById("leaderboardList");

  const leaderboardStatus =
    document.getElementById("leaderboardStatus");

  const petsCollection = collection(db, "pets");

  const petsQuery = query(petsCollection);

  onSnapshot(petsQuery, (snapshot) => {
    const players = [];

    snapshot.forEach((petDocument) => {
      const pet = petDocument.data();

      players.push({
        id: petDocument.id,
        name: pet.name || "Unnamed Pet",
        species: pet.species || "frog",
        coins: Number(pet.coins) || 0
      });
    });

    players.sort((a, b) => b.coins - a.coins);

    leaderboardList.innerHTML = "";

    if (players.length === 0) {
      leaderboardStatus.textContent = "No players yet!";
      return;
    }

    leaderboardStatus.textContent =
      `${players.length} player(s) competing`;

    players.forEach((player, index) => {
      const entry = document.createElement("div");
      entry.className = "leaderboard-entry";

      const rank = document.createElement("div");
      rank.className = "leaderboard-rank";

      const medals = ["🥇", "🥈", "🥉"];
      rank.textContent = medals[index] || `#${index + 1}`;

      const pet = document.createElement("div");
      pet.className = "leaderboard-pet";
      pet.textContent = petEmojis[player.species] || "🐾";

      const info = document.createElement("div");
      info.className = "leaderboard-info";

      const name = document.createElement("div");
      name.className = "leaderboard-name";
      name.textContent = player.name;

      const coins = document.createElement("div");
      coins.className = "leaderboard-coins";
      coins.textContent = `${player.coins} coins`;

      info.appendChild(name);
      info.appendChild(coins);

      entry.appendChild(rank);
      entry.appendChild(pet);
      entry.appendChild(info);

      leaderboardList.appendChild(entry);
    });

  }, (error) => {
    console.error("Leaderboard error:", error);
    leaderboardStatus.textContent =
      "Could not load the leaderboard.";
  });
}

function generateWalkQRCode() {
  const qrContainer = document.getElementById("qrCode");

  if (!qrContainer || !window.QRCode) {
    console.error("QR code library or container unavailable.");
    return;
  }

  const walkURL = new URL("./walk.html", window.location.href).href;

  new QRCode(qrContainer, {
    text: walkURL,
    width: 200,
    height: 200,
    correctLevel: QRCode.CorrectLevel.H
  });
}

generateWalkQRCode();
