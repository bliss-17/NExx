
"use strict";

// ==========================================
// PROJECT ECHO — LIVE VISION SYSTEM
// ==========================================

// 1. CONNECT HTML ELEMENTS

const video = document.getElementById("camera");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");

const startButton = document.getElementById("startButton");
const stopButton = document.getElementById("stopButton");

const systemStatus = document.getElementById("systemStatus");
const scanStatus = document.getElementById("scanStatus");
const cameraMessage = document.getElementById("cameraMessage");
const activityLog = document.getElementById("activityLog");

const faceCount = document.getElementById("faceCount");
const confidence = document.getElementById("confidence");
const position = document.getElementById("position");

// 2. SYSTEM VARIABLES

let detector = null;
let cameraStream = null;
let scanning = false;
let loading = false;
let animationId = null;
let lastVideoTime = -1;

// 3. SYSTEM LOG
// Uses arguments instead of a declared parameter
// to avoid Acode's implicit-any warning.

function logActivity() {
  activityLog.textContent = String(arguments[0] || "");
}

// 4. LOAD AI FACE DETECTOR

async function loadDetector() {

  scanStatus.textContent = "LOADING AI MODEL";
  logActivity("Connecting to MediaPipe...");

  const mediaPipe = await import(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs"
  );

  const vision = await mediaPipe.FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
  );

  detector = await mediaPipe.FaceDetector.createFromOptions(
    vision,
    {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite"
      },
      runningMode: "VIDEO",
      minDetectionConfidence: 0.5
    }
  );

  logActivity("AI detector successfully loaded.");
}

// 5. START CAMERA

async function startScanner() {

  if (scanning || loading) return;

  loading = true;
  startButton.disabled = true;

  systemStatus.innerHTML =
    '<span class="status-dot"></span> INITIALIZING';

  scanStatus.textContent = "CONNECTING CAMERA";

  logActivity("Requesting front camera permission...");

  try {

    if (
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      throw new Error(
        "Camera requires HTTPS or localhost."
      );
    }

    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: "user" },
        width: { ideal: 640 },
        height: { ideal: 480 }
      }
    });

    video.srcObject = cameraStream;

    await new Promise((resolve, reject) => {

      video.onloadedmetadata = resolve;

      video.onerror = () => {
        reject(new Error("Camera video failed to load."));
      };

    });

    await video.play();

    logActivity("Camera connected. Loading AI...");

    await loadDetector();

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    video.style.display = "block";
    cameraMessage.style.display = "none";

    scanning = true;
    loading = false;
    lastVideoTime = -1;

    systemStatus.innerHTML =
      '<span class="status-dot" style="background:#168cff"></span> ONLINE';

    scanStatus.textContent = "SCANNING ACTIVE";

    stopButton.disabled = false;

    logActivity("Scanner active. Searching for faces...");

    detectFaces();

  } catch (error) {

    console.error("PROJECT ECHO ERROR:", error);

    let errorMessage = "Unknown error";

    if (
      error &&
      typeof error === "object" &&
      "message" in error
    ) {
      errorMessage = String(error.message);
    }

    loading = false;
    stopScanner();

    systemStatus.innerHTML =
      '<span class="status-dot" style="background:#e34c63"></span> ERROR';

    scanStatus.textContent = "INITIALIZATION FAILED";

    logActivity("ERROR: " + errorMessage);

    alert(
      "PROJECT ECHO ERROR\n\n" +
      errorMessage +
      "\n\nCheck internet, camera permission and preview security."
    );
  }
}

// 6. LIVE DETECTION LOOP

function detectFaces() {

  if (!scanning || !detector) return;

  if (
    video.readyState >= 2 &&
    video.currentTime !== lastVideoTime
  ) {

    lastVideoTime = video.currentTime;

    try {

      const result = detector.detectForVideo(
        video,
        performance.now()
      );

      drawDetections(result.detections || []);

    } catch (error) {

      console.error("Detection error:", error);

      logActivity("Detection error. Restart the scanner.");

    }
  }

  if (scanning) {
    animationId = requestAnimationFrame(detectFaces);
  }
}

// 7. DRAW DETECTION RESULTS

function drawDetections(detections) {

  ctx.clearRect(
    0,
    0,
    canvas.width,
    canvas.height
  );

  faceCount.textContent =
    String(detections.length).padStart(2, "0");

  if (detections.length === 0) {

    confidence.textContent = "--";
    position.textContent = "--";

    scanStatus.textContent = "SEARCHING FOR FACE";

    logActivity("Camera active. No face detected.");

    return;
  }

  const face = detections[0];
  const box = face.boundingBox;

  scanStatus.textContent = "FACE DETECTED";

  // DRAW BLUE FACE BOX

  ctx.strokeStyle = "#168cff";
  ctx.lineWidth = 3;
  ctx.shadowColor = "#168cff";
  ctx.shadowBlur = 12;

  ctx.strokeRect(
    box.originX,
    box.originY,
    box.width,
    box.height
  );

  ctx.shadowBlur = 0;

  // DRAW FACIAL POINTS

  if (face.keypoints) {

    for (const point of face.keypoints) {

      ctx.beginPath();
      ctx.fillStyle = "#53bdff";

      ctx.arc(
        point.x * canvas.width,
        point.y * canvas.height,
        4,
        0,
        Math.PI * 2
      );

      ctx.fill();
    }
  }

  // CONFIDENCE SCORE

  const score = face.categories?.[0]?.score;

  confidence.textContent =
    score !== undefined
      ? Math.round(score * 100) + "%"
      : "FOUND";

  // FACE POSITION

  const centerX = Math.round(
    box.originX + box.width / 2
  );

  const centerY = Math.round(
    box.originY + box.height / 2
  );

  position.textContent = centerX + "," + centerY;

  logActivity(
    "Face detected. Confidence: " +
    confidence.textContent
  );
}

// 8. STOP CAMERA

function stopScanner() {

  scanning = false;

  if (animationId !== null) {

    cancelAnimationFrame(animationId);

    animationId = null;
  }

  if (cameraStream) {

    cameraStream.getTracks().forEach(function(track) {
      track.stop();
    });

    cameraStream = null;
  }

  video.pause();
  video.srcObject = null;
  video.style.display = "none";

  cameraMessage.style.display = "flex";

  ctx.clearRect(
    0,
    0,
    canvas.width,
    canvas.height
  );

  faceCount.textContent = "00";
  confidence.textContent = "--";
  position.textContent = "--";

  systemStatus.innerHTML =
    '<span class="status-dot"></span> OFFLINE';

  scanStatus.textContent = "AWAITING INPUT";

  startButton.disabled = false;
  stopButton.disabled = true;

  logActivity("Scanner stopped. Camera disconnected.");
}

// 9. BUTTON EVENTS

startButton.addEventListener("click", startScanner);

stopButton.addEventListener("click", stopScanner);

// 10. AUTOMATIC CLEANUP

window.addEventListener("pagehide", stopScanner);
