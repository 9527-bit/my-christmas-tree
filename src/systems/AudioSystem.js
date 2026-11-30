/**
 * Audio Playback & Frame-Rate-Independent Spectral Energy Analyser
 * - Uses Three.js Audio + AudioAnalyser (FFT 64)
 * - Auto-unlocks and plays default ./bgm.mp3 on first user interaction
 * - Supports custom audio upload with proper ObjectURL revocation
 */

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { damp } from '../utils/math.js';

export class AudioSystem {
  constructor(camera) {
    this.listener = new THREE.AudioListener();
    camera.add(this.listener);

    this.sound = new THREE.Audio(this.listener);
    this.loader = new THREE.AudioLoader();
    this.analyser = new THREE.AudioAnalyser(this.sound, 64);

    this.energy = 0;
    this.isLoading = false;
    this.hasBuffer = false;
    this.trackName = 'Christmas BGM';
    this.customObjectUrl = null;
    this.onStateChange = null;
  }

  get isPlaying() {
    return Boolean(this.sound.isPlaying);
  }

  #notify(statusText) {
    this.onStateChange?.({
      isPlaying: this.isPlaying,
      isLoading: this.isLoading,
      hasBuffer: this.hasBuffer,
      trackName: this.trackName,
      statusText,
    });
  }

  async #resumeContext() {
    if (this.sound.context.state === 'suspended') {
      try {
        await this.sound.context.resume();
      } catch {
        // Ignore if not triggered by user gesture
      }
    }
  }

  loadDefaultTrack(autoPlay = true) {
    if (this.isLoading || this.hasBuffer) {
      if (autoPlay && this.hasBuffer && !this.isPlaying) {
        this.play();
      }
      return;
    }

    this.isLoading = true;
    this.#notify('Loading music...');

    this.loader.load(
      CONFIG.audio.defaultTrack,
      async (buffer) => {
        this.isLoading = false;
        this.hasBuffer = true;
        this.trackName = 'bgm.mp3';
        this.sound.setBuffer(buffer);
        this.sound.setLoop(true);
        this.sound.setVolume(CONFIG.audio.defaultVolume);
        if (autoPlay) {
          await this.#resumeContext();
          this.sound.play();
        }
        this.#notify();
      },
      undefined,
      () => {
        this.isLoading = false;
        this.#notify('No default BGM found');
      }
    );
  }

  async loadCustomFile(file) {
    if (!file) return;
    await this.#resumeContext();

    if (this.sound.isPlaying) this.sound.stop();
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }

    const objectUrl = URL.createObjectURL(file);
    this.customObjectUrl = objectUrl;
    this.isLoading = true;
    this.#notify('Loading track...');

    this.loader.load(
      objectUrl,
      (buffer) => {
        this.isLoading = false;
        this.hasBuffer = true;
        this.trackName = file.name.replace(/\.[^.]+$/, '');
        this.sound.setBuffer(buffer);
        this.sound.setLoop(true);
        this.sound.setVolume(CONFIG.audio.defaultVolume);
        this.sound.play();
        // Decoded into AudioBuffer; safe to revoke blob URL immediately
        URL.revokeObjectURL(objectUrl);
        this.customObjectUrl = null;
        this.#notify(`Playing: ${this.trackName}`);
      },
      undefined,
      () => {
        this.isLoading = false;
        URL.revokeObjectURL(objectUrl);
        this.customObjectUrl = null;
        this.#notify('Failed to decode audio file');
      }
    );
  }

  async play() {
    await this.#resumeContext();
    if (!this.hasBuffer) {
      this.loadDefaultTrack(true);
      return;
    }
    if (!this.sound.isPlaying) {
      this.sound.play();
      this.#notify();
    }
  }

  pause() {
    if (this.sound.isPlaying) {
      this.sound.pause();
      this.#notify();
    }
  }

  async togglePlay() {
    if (this.isLoading) return;
    if (!this.hasBuffer) {
      this.loadDefaultTrack(true);
      return;
    }
    if (this.sound.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  update(dt) {
    let rawEnergy = 0;
    if (this.sound.isPlaying) {
      const freq = this.analyser.getFrequencyData();
      // Weight lower-mid frequencies for punchy beat response
      let sum = 0;
      const bins = Math.min(freq.length, 16);
      for (let i = 0; i < bins; i++) {
        sum += freq[i];
      }
      rawEnergy = Math.min(1.5, sum / (bins * 115));
    }
    this.energy = damp(this.energy, rawEnergy, 11, dt);
    return this.energy;
  }

  dispose() {
    if (this.customObjectUrl) URL.revokeObjectURL(this.customObjectUrl);
    if (this.sound.isPlaying) this.sound.stop();
  }
}
