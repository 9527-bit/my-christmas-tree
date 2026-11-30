/**
 * MediaPipe AI Hand Gesture System
 * - On-demand WASM + GPU HandLandmarker loading with visible loading & error feedback
 * - Live mirrored 21-point golden skeleton overlay on `#webcam-preview`
 * - Multi-frame gesture stabilization (hysteresis) to prevent mode flickering
 * - Supported gestures:
 *   👌 Pinch -> Focus photo | 🖐 5 Fingers -> Scatter + Hand Orbit
 *   ☝️ / ✌️ / 🤟 -> Shapes 1 / 2 / 3 | ✊ Fist -> Tree
 */

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export class GestureSystem {
  constructor({ wrapperEl, videoEl, canvasEl, debugEl, onGestureMode, onStatusChange }) {
    this.wrapperEl = wrapperEl;
    this.videoEl = videoEl;
    this.canvasEl = canvasEl;
    this.ctx = canvasEl?.getContext('2d') ?? null;
    this.debugEl = debugEl;

    this.onGestureMode = onGestureMode;
    this.onStatusChange = onStatusChange;

    this.handLandmarker = null;
    this.isRunning = false;
    this.isLoading = false;
    this.lastVideoTime = -1;
    this.rafId = 0;

    // Hysteresis state: require N consistent frames before firing mode change
    this.candidateAction = null;
    this.candidateFrames = 0;
    this.committedAction = null;
    this.requiredHoldFrames = 4;

    this.handState = {
      detected: false,
      x: 0,
      y: 0,
      label: 'Idle',
    };
  }

  async toggle() {
    if (this.isLoading) return;
    if (this.isRunning) {
      this.stop();
    } else {
      await this.start();
    }
  }

  #setStatus(text, isError = false) {
    if (this.debugEl) {
      this.debugEl.textContent = text;
      this.debugEl.dataset.error = isError ? 'true' : 'false';
    }
    this.handState.label = text;
    this.onStatusChange?.({
      running: this.isRunning,
      loading: this.isLoading,
      text,
      isError,
    });
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.#showWrapper();
      this.#setStatus('Camera unavailable (HTTPS required)', true);
      return;
    }

    this.isLoading = true;
    this.#showWrapper();
    this.#setStatus('Loading AI Hand Model...');

    try {
      if (!this.handLandmarker) {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm'
        );
        this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
        });
      }

      this.#setStatus('Requesting webcam access...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
        audio: false,
      });

      this.videoEl.srcObject = stream;
      await this.videoEl.play();

      this.canvasEl.width = this.videoEl.videoWidth || 320;
      this.canvasEl.height = this.videoEl.videoHeight || 240;

      this.isLoading = false;
      this.isRunning = true;
      this.lastVideoTime = -1;
      this.committedAction = null;
      this.#setStatus('Webcam active · Show hand');
      this.#loop();
    } catch (err) {
      this.isLoading = false;
      this.isRunning = false;
      const reason = err?.name === 'NotAllowedError'
        ? 'Camera permission denied'
        : `Camera error: ${err?.message || 'Unavailable'}`;
      this.#setStatus(reason, true);
    }
  }

  stop() {
    this.isRunning = false;
    this.isLoading = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    const stream = this.videoEl?.srcObject;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      this.videoEl.srcObject = null;
    }
    this.#clearCanvas();
    this.#hideWrapper();
    this.handState.detected = false;
    this.committedAction = null;
    this.#setStatus('Gesture disabled');
  }

  #showWrapper() {
    if (!this.wrapperEl) return;
    this.wrapperEl.hidden = false;
    requestAnimationFrame(() => {
      this.wrapperEl.classList.add('is-visible');
    });
  }

  #hideWrapper() {
    if (!this.wrapperEl) return;
    this.wrapperEl.classList.remove('is-visible');
    setTimeout(() => {
      if (!this.isRunning && !this.isLoading) {
        this.wrapperEl.hidden = true;
      }
    }, 350);
  }

  #clearCanvas() {
    if (this.ctx && this.canvasEl) {
      this.ctx.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
    }
  }

  #drawSkeleton(landmarks) {
    if (!this.ctx || !this.canvasEl) return;
    const { width: w, height: h } = this.canvasEl;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    // Mirror X to match mirrored video preview
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);

    ctx.strokeStyle = 'rgba(247, 223, 148, 0.78)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      const p1 = landmarks[a];
      const p2 = landmarks[b];
      ctx.moveTo(p1.x * w, p1.y * h);
      ctx.lineTo(p2.x * w, p2.y * h);
    }
    ctx.stroke();

    for (let i = 0; i < landmarks.length; i++) {
      const p = landmarks[i];
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.fillStyle = isTip ? '#ff6b6b' : '#ffe89e';
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, isTip ? 4.2 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  #loop = () => {
    if (!this.isRunning) return;
    if (this.videoEl.readyState >= 2 && this.videoEl.videoWidth > 0) {
      if (this.videoEl.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = this.videoEl.currentTime;
        try {
          const result = this.handLandmarker.detectForVideo(this.videoEl, performance.now());
          this.#processResult(result);
        } catch {
          // Skip transient frame errors
        }
      }
    }
    this.rafId = requestAnimationFrame(this.#loop);
  };

  #processResult(result) {
    if (!result.landmarks || result.landmarks.length === 0) {
      this.handState.detected = false;
      this.candidateAction = null;
      this.candidateFrames = 0;
      this.#clearCanvas();
      if (this.debugEl) this.debugEl.textContent = 'No hand detected';
      return;
    }

    const lm = result.landmarks[0];
    this.#drawSkeleton(lm);
    this.handState.detected = true;

    // Mirrored horizontal hand position [-1, 1]
    this.handState.x = -(lm[9].x - 0.5) * 2;
    this.handState.y = (lm[9].y - 0.5) * 2;

    const wrist = lm[0];
    const middleMCP = lm[9];
    const handSize = Math.hypot(middleMCP.x - wrist.x, middleMCP.y - wrist.y);
    if (handSize < 0.025) return;

    const distSq = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
    const fingers = [
      distSq(wrist, lm[4]) > distSq(wrist, lm[2]) * 1.12, // Thumb
      distSq(wrist, lm[8]) > distSq(wrist, lm[5]) * 1.05, // Index
      distSq(wrist, lm[12]) > distSq(wrist, lm[9]) * 1.05, // Middle
      distSq(wrist, lm[16]) > distSq(wrist, lm[13]) * 1.05, // Ring
      distSq(wrist, lm[20]) > distSq(wrist, lm[17]) * 1.05, // Pinky
    ];

    const totalFingers = fingers.filter(Boolean).length;
    const noThumbCount = fingers.slice(1).filter(Boolean).length;

    const pinchDist = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y);
    const pinchRatio = pinchDist / handSize;

    const tips = [lm[8], lm[12], lm[16], lm[20]];
    const avgTipDist =
      tips.reduce((acc, tip) => acc + Math.hypot(tip.x - wrist.x, tip.y - wrist.y), 0) / 4;
    const extensionRatio = avgTipDist / handSize;

    let action = 'TREE';
    let label = '🌲 Tree';

    if (pinchRatio < 0.34 && noThumbCount > 0) {
      action = 'FOCUS';
      label = '👌 Pinch · Focus';
    } else if (totalFingers === 5 && extensionRatio > 1.48) {
      action = 'SCATTER';
      label = '🖐 Open · Scatter';
    } else if (noThumbCount === 3) {
      action = 'NUM_3';
      label = '🤟 3 · Shape 3';
    } else if (noThumbCount === 2) {
      action = 'NUM_2';
      label = '✌️ 2 · Shape 2';
    } else if (noThumbCount === 1) {
      action = 'NUM_1';
      label = '☝️ 1 · Shape 1';
    }

    if (this.debugEl) {
      this.debugEl.textContent = label;
    }

    // Stabilize over consecutive frames before switching mode
    if (action === this.candidateAction) {
      this.candidateFrames++;
      if (this.candidateFrames >= this.requiredHoldFrames && action !== this.committedAction) {
        this.committedAction = action;
        this.onGestureMode?.(action, label);
      }
    } else {
      this.candidateAction = action;
      this.candidateFrames = 1;
    }
  }
}
