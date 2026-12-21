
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
  }

  previousMotion = motion;
}

async function startWalking() {
  if (walking) return;

  // Some iPhones require permission after a button press.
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

startButton.addEventListener("click", startWalking);
stopButton.addEventListener("click", stopWalking);

updateDisplay();
