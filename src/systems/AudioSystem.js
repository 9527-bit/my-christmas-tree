/**
 * Streaming Web Audio Playback & Spectral Energy Analyser (3.0 Edition)
 * - Uses native `<audio>` streaming + `MediaElementAudioSourceNode` -> `AnalyserNode`
 * - Plays immediately from the first buffered chunk (~80ms) instead of waiting for full MP3 download/decode
 * - Supports custom uploaded audio files with proper ObjectURL cleanup
 */

import { CONFIG } from '../config.js';
import { damp } from '../utils/math.js';

export class AudioSystem {
  constructor() {
    this.audioEl = new Audio();
    this.audioEl.src = CONFIG.audio.defaultTrack;
    this.audioEl.loop = true;
    this.audioEl.preload = 'metadata';
    this.audioEl.volume = CONFIG.audio.defaultVolume;
    this.audioEl.crossOrigin = 'anonymous';

    this.audioCtx = null;
    this.analyser = null;
    this.freqData = null;

    this.energy = 0;
    this.isLoading = false;
    this.trackName = 'bgm.mp3';
    this.customObjectUrl = null;
    this.onStateChange = null;

    this.audioEl.addEventListener('playing', () => {
      this.isLoading = false;
      this.#notify();
    });
    this.audioEl.addEventListener('pause', () => {
      this.#notify();
    });
    this.audioEl.addEventListener('waiting', () => {
      this.isLoading = true;
      this.#notify();
    });
    this.audioEl.addEventListener('error', () => {
      this.isLoading = false;
      this.#notify('Audio track unavailable');
    });
  }

  get isPlaying() {
    return !this.audioEl.paused && !this.audioEl.ended;
  }

  #ensureAnalyserGraph() {
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.audioCtx = new AudioCtx();
      const source = this.audioCtx.createMediaElementSource(this.audioEl);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      source.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);
    } catch {
      // Fallback: audio still plays natively even if Web Audio graph fails
      this.analyser = null;
    }
  }

  #notify(statusText) {
    this.onStateChange?.({
      isPlaying: this.isPlaying,
      isLoading: this.isLoading,
      trackName: this.trackName,
      statusText,
    });
  }

  async play() {
    this.#ensureAnalyserGraph();
    try {
      await this.audioEl.play();
      this.#notify();
    } catch {
      // Autoplay blocked prior to gesture
    }
  }

  pause() {
    this.audioEl.pause();
    this.#notify();
  }

  async togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  async loadCustomFile(file) {
    if (!file) return;
    this.audioEl.pause();
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }

    const objectUrl = URL.createObjectURL(file);
    this.customObjectUrl = objectUrl;
    this.trackName = file.name.replace(/\.[^.]+$/, '');
    this.audioEl.src = objectUrl;
    this.audioEl.load();
    await this.play();
    this.#notify(`Playing: ${this.trackName}`);
  }

  update(dt) {
    let rawEnergy = 0;
    if (this.isPlaying && this.analyser && this.freqData) {
      this.analyser.getByteFrequencyData(this.freqData);
      let sum = 0;
      const bins = Math.min(this.freqData.length, 20);
      for (let i = 0; i < bins; i++) {
        sum += this.freqData[i];
      }
      rawEnergy = Math.min(1.5, sum / (bins * 118));
    }
    this.energy = damp(this.energy, rawEnergy, 11, dt);
    return this.energy;
  }

  dispose() {
    this.audioEl.pause();
    if (this.customObjectUrl) URL.revokeObjectURL(this.customObjectUrl);
    this.audioCtx?.close?.().catch(() => {});
  }
}
