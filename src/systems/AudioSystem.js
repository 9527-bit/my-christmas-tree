/**
 * Hi-Fi Web Audio Playback, Lossless Polyphonic Crystal Celesta Synth & Spectral Analyser
 * - Glitch-free `AudioContext({ latencyHint: 'playback' })` with parallel sidechain `AnalyserNode`
 *   (never places `AnalyserNode` in series with speaker output)
 * - Supports 3 seamless modes:
 *   1) `bgm`     — Remastered `bgm.mp3` ("喜帖街 · 精修母带") with soft-knee mastering headroom
 *   2) `crystal` — 48kHz Lossless Stereo Crystal Celesta & Velvet Pad Christmas Suite
 *                  (Silent Night & We Wish You a Merry Christmas with native ConvolverNode hall reverb)
 *   3) `custom`  — User-uploaded local audio file (FLAC / WAV / M4A / MP3)
 */

import { CONFIG } from '../config.js';
import { damp } from '../utils/math.js';

// MIDI note number -> Frequency (Hz)
function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Expressive 2-hand polyphonic score:
 * Part I:  Silent Night (平安夜, Bb Major / C Major warm celesta voicing, 3/4 waltz)
 * Part II: We Wish You a Merry Christmas (祝你圣诞快乐, C Major)
 * Format per event: [beatOffset, durationBeats, [melodyMidi...], [padChordMidi...]]
 */
const CRYSTAL_SUITE_BPM = 84;
const CRYSTAL_SUITE_TOTAL_BEATS = 96;
const CRYSTAL_SUITE_EVENTS = [
  // --- Part I: Silent Night (平安夜, 3/4, 48 beats) ---
  // Bar 1-2: G4 . A4 G4 | E4 . .
  [0, 1.5, [67, 64], [48, 55, 60]],
  [1.5, 0.5, [69], null],
  [2.0, 1.0, [67], [52]],
  [3.0, 3.0, [64, 60], [48, 55, 60]],
  // Bar 3-4: G4 . A4 G4 | E4 . .
  [6.0, 1.5, [67, 64], [48, 55, 60]],
  [7.5, 0.5, [69], null],
  [8.0, 1.0, [67], [52]],
  [9.0, 3.0, [64, 60], [48, 55, 60]],
  // Bar 5-6: D5 . D5 | B4 . .
  [12.0, 2.0, [74, 65], [43, 50, 59]],
  [14.0, 1.0, [74], [55]],
  [15.0, 3.0, [71, 62], [43, 50, 59]],
  // Bar 7-8: C5 . C5 | G4 . .
  [18.0, 2.0, [72, 64], [48, 55, 60]],
  [20.0, 1.0, [72], [52]],
  [21.0, 3.0, [67, 60], [48, 55, 60]],
  // Bar 9-10: A4 . A4 | C5 . B4 A4
  [24.0, 2.0, [69, 60], [41, 48, 57]],
  [26.0, 1.0, [69], [53]],
  [27.0, 1.5, [72, 65], [41, 48, 57]],
  [28.5, 0.5, [71], null],
  [29.0, 1.0, [69], [53]],
  // Bar 11-12: G4 . A4 G4 | E4 . .
  [30.0, 1.5, [67, 64], [48, 55, 60]],
  [31.5, 0.5, [69], null],
  [32.0, 1.0, [67], [52]],
  [33.0, 3.0, [64, 60], [48, 55, 60]],
  // Bar 13-14: A4 . A4 | C5 . B4 A4
  [36.0, 2.0, [69, 60], [41, 48, 57]],
  [38.0, 1.0, [69], [53]],
  [39.0, 1.5, [72, 65], [41, 48, 57]],
  [40.5, 0.5, [71], null],
  [41.0, 1.0, [69], [53]],
  // Bar 15-16: G4 . A4 G4 | E4 . . (with gentle high C6 shimmer)
  [42.0, 1.5, [67, 64], [48, 55, 60]],
  [43.5, 0.5, [69], null],
  [44.0, 1.0, [67], [52]],
  [45.0, 3.0, [64, 72, 79], [48, 55, 60]],

  // --- Part II: Silent Night Coda & Starlight Resolution (beats 48..72) ---
  // Bar 17-18: D5 . D5 | F5 . D5 B4
  [48.0, 2.0, [74, 65], [43, 50, 59]],
  [50.0, 1.0, [74], [55]],
  [51.0, 1.5, [77, 67], [43, 50, 59]],
  [52.5, 0.5, [74], null],
  [53.0, 1.0, [71], [55]],
  // Bar 19-20: C5 . . | E5 . .
  [54.0, 3.0, [72, 64], [48, 55, 60]],
  [57.0, 3.0, [76, 67], [45, 52, 60]],
  // Bar 21-22: C5 G4 E4 | G4 . F4 D4
  [60.0, 1.0, [72, 64], [48, 55, 60]],
  [61.0, 1.0, [67], null],
  [62.0, 1.0, [64], [52]],
  [63.0, 1.5, [67, 59], [43, 50, 59]],
  [64.5, 0.5, [65], null],
  [65.0, 1.0, [62], [50]],
  // Bar 23-24: C4 . . | Gentle sparkling arpeggio turnaround
  [66.0, 3.0, [60, 64, 72], [48, 55, 60]],
  [69.0, 1.0, [67], [48, 55]],
  [70.0, 1.0, [72], null],
  [71.0, 1.0, [76], null],

  // --- Part III: We Wish You a Merry Christmas (3/4, beats 72..96) ---
  // Pickup & Phrase 1: G4 | C5 C5 D5 C5 B4 | A4 A4
  [71.5, 0.5, [67], null],
  [72.0, 1.0, [72, 64], [48, 55, 60]],
  [73.0, 0.5, [72], null],
  [73.5, 0.5, [74], null],
  [74.0, 0.5, [72], [52]],
  [74.5, 0.5, [71], null],
  [75.0, 1.0, [69, 60], [41, 48, 57]],
  [76.0, 1.0, [69], null],
  [77.0, 1.0, [69], [53]],
  // Phrase 2: D5 D5 E5 D5 C5 | B4 G4
  [78.0, 1.0, [74, 66], [50, 57, 62]],
  [79.0, 0.5, [74], null],
  [79.5, 0.5, [76], null],
  [80.0, 0.5, [74], [54]],
  [80.5, 0.5, [72], null],
  [81.0, 1.0, [71, 62], [43, 50, 59]],
  [82.0, 1.0, [67], null],
  [83.0, 1.0, [67], [55]],
  // Phrase 3: E5 E5 F5 E5 D5 | C5 A4 G4 G4
  [84.0, 1.0, [76, 67], [48, 55, 64]],
  [85.0, 0.5, [76], null],
  [85.5, 0.5, [77], null],
  [86.0, 0.5, [76], [52]],
  [86.5, 0.5, [74], null],
  [87.0, 1.0, [72, 64], [45, 52, 60]],
  [88.0, 1.0, [69], null],
  [89.0, 0.5, [67], [52]],
  [89.5, 0.5, [67], null],
  // Phrase 4: A4 D5 B4 | C5 . .
  [90.0, 1.0, [69, 60], [41, 48, 57]],
  [91.0, 1.0, [74, 65], [43, 50, 59]],
  [92.0, 1.0, [71, 62], null],
  [93.0, 2.8, [72, 64, 79], [48, 55, 60]],
];

export class AudioSystem {
  constructor() {
    this.audioEl = new Audio();
    this.audioEl.src = CONFIG.audio.defaultTrack;
    this.audioEl.loop = true;
    this.audioEl.preload = 'auto';
    this.audioEl.volume = 1.0; // Volume managed cleanly in Web Audio GainNode to prevent clipping
    this.audioEl.crossOrigin = 'anonymous';

    this.mode = CONFIG.audio.defaultMode || 'bgm'; // 'bgm' | 'crystal' | 'custom'
    this.audioCtx = null;
    this.mediaSource = null;
    this.mediaGain = null;
    this.synthBus = null;
    this.reverbConvolver = null;
    this.reverbWetGain = null;
    this.masterGain = null;
    this.analyser = null;
    this.freqData = null;

    this.synthPlaying = false;
    this.synthTimer = 0;
    this.synthStartCtxTime = 0;
    this.synthNextBeatCursor = 0;
    this.synthLoopIndex = 0;
    this.activeNodes = new Set();

    this.energy = 0;
    this.isLoading = false;
    this.customTrackName = '';
    this.customObjectUrl = null;
    this.onStateChange = null;

    this.audioEl.addEventListener('playing', () => {
      if (this.mode !== 'crystal') {
        this.isLoading = false;
        this.#notify();
      }
    });
    this.audioEl.addEventListener('pause', () => {
      if (this.mode !== 'crystal') {
        this.#notify();
      }
    });
    this.audioEl.addEventListener('waiting', () => {
      if (this.mode !== 'crystal') {
        this.isLoading = true;
        this.#notify();
      }
    });
    this.audioEl.addEventListener('error', () => {
      if (this.mode !== 'crystal') {
        this.isLoading = false;
        // Gracefully fall back to lossless Crystal Celesta if network MP3 fails
        this.setTrackMode('crystal', true);
      }
    });
  }

  get isPlaying() {
    if (this.mode === 'crystal') {
      return this.synthPlaying && this.audioCtx?.state === 'running';
    }
    return !this.audioEl.paused && !this.audioEl.ended;
  }

  get trackName() {
    if (this.mode === 'crystal') return '水晶八音盒 · 无损圣诞组曲';
    if (this.mode === 'custom' && this.customTrackName) return this.customTrackName;
    return '喜帖街 · 精修母带';
  }

  #buildConcertHallImpulse(ctx) {
    const sampleRate = ctx.sampleRate;
    const duration = 2.5;
    const length = Math.floor(sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Pre-delay 16ms + smooth velvet exponential decay
        const preDelay = i < sampleRate * 0.016 ? i / (sampleRate * 0.016) : 1.0;
        const env = Math.pow(1 - t, 2.8) * preDelay;
        const white = Math.random() * 2 - 1;
        // Progressive high-frequency air absorption as reverb tail decays
        const dampFactor = 0.22 + (1 - t) * 0.48;
        lp += (white - lp) * dampFactor;
        data[i] = lp * env * 0.42;
      }
    }
    return impulse;
  }

  #ensureAudioGraph() {
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      // 'playback' latencyHint gives the OS audio thread a generous buffer so 3D WebGL frames never crackle
      this.audioCtx = new AudioCtx({ latencyHint: 'playback' });
      const ctx = this.audioCtx;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = CONFIG.audio.defaultVolume;

      // Soft-knee audiophile mastering compressor / brickwall safety ceiling
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 18;
      compressor.ratio.value = 2.5;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.22;

      // Subtle warm EQ polish
      const warmLow = ctx.createBiquadFilter();
      warmLow.type = 'lowshelf';
      warmLow.frequency.value = 110;
      warmLow.gain.value = 1.4;

      const silkyAir = ctx.createBiquadFilter();
      silkyAir.type = 'highshelf';
      silkyAir.frequency.value = 11000;
      silkyAir.gain.value = 1.0;

      // MediaElement path
      this.mediaGain = ctx.createGain();
      this.mediaGain.gain.value = 0.92;
      this.mediaSource = ctx.createMediaElementSource(this.audioEl);
      this.mediaSource.connect(this.mediaGain);
      this.mediaGain.connect(warmLow);

      // Lossless Crystal Celesta Synth path + Stereo Concert Hall Reverb
      this.synthBus = ctx.createGain();
      this.synthBus.gain.value = 0.95;

      this.reverbConvolver = ctx.createConvolver();
      this.reverbConvolver.buffer = this.#buildConcertHallImpulse(ctx);
      this.reverbWetGain = ctx.createGain();
      this.reverbWetGain.gain.value = 0.36;

      this.synthBus.connect(warmLow);
      this.synthBus.connect(this.reverbConvolver);
      this.reverbConvolver.connect(this.reverbWetGain);
      this.reverbWetGain.connect(warmLow);

      // Master bus -> speakers
      warmLow.connect(silkyAir);
      silkyAir.connect(compressor);
      compressor.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // Parallel sidechain tap for 3D particle audio-reactivity (never in series with output!)
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.masterGain.connect(this.analyser);
    } catch {
      this.analyser = null;
    }
  }

  #scheduleCelestaNote(midi, startTime, durationSec, velocity = 0.22) {
    const ctx = this.audioCtx;
    if (!ctx || !this.synthBus) return;

    const freq = midiToHz(midi);
    const voiceGain = ctx.createGain();
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      // Natural grand celesta stereo perspective: bass left, treble right
      panner.pan.setValueAtTime(Math.max(-0.42, Math.min(0.42, (midi - 66) * 0.024)), startTime);
      voiceGain.connect(panner);
      panner.connect(this.synthBus);
    } else {
      voiceGain.connect(this.synthBus);
    }

    // Soft felt-mallet 5ms attack + natural exponential crystal resonance decay
    const releaseEnd = startTime + Math.max(durationSec * 1.45, 1.35);
    voiceGain.gain.setValueAtTime(0.0001, startTime);
    voiceGain.gain.linearRampToValueAtTime(velocity, startTime + 0.006);
    voiceGain.gain.exponentialRampToValueAtTime(velocity * 0.38, startTime + 0.28);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);

    // 1. Fundamental pure acoustic bar resonance
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc1.connect(voiceGain);

    // 2. Second harmonic warmth
    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.22, startTime);
    harmGain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.55);
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, startTime);
    osc2.connect(harmGain);
    harmGain.connect(voiceGain);

    // 3. Silver music-box tine bell transient (decays in 85ms for sparkling crystal attack)
    const bellGain = ctx.createGain();
    bellGain.gain.setValueAtTime(0.14, startTime);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);
    const oscBell = ctx.createOscillator();
    oscBell.type = 'sine';
    oscBell.frequency.setValueAtTime(freq * 4.0, startTime);
    oscBell.connect(bellGain);
    bellGain.connect(voiceGain);

    osc1.start(startTime);
    osc2.start(startTime);
    oscBell.start(startTime);
    osc1.stop(releaseEnd + 0.03);
    osc2.stop(releaseEnd + 0.03);
    oscBell.stop(startTime + 0.11);

    this.activeNodes.add(voiceGain);
    osc1.onended = () => {
      voiceGain.disconnect();
      panner?.disconnect();
      this.activeNodes.delete(voiceGain);
    };
  }

  #scheduleWarmPadChord(midiList, startTime, durationSec) {
    const ctx = this.audioCtx;
    if (!ctx || !this.synthBus || !midiList?.length) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(560, startTime);
    filter.Q.value = 0.7;

    const padGain = ctx.createGain();
    const end = startTime + durationSec + 0.9;
    const perNoteAmp = 0.055 / Math.sqrt(midiList.length);

    padGain.gain.setValueAtTime(0.0001, startTime);
    padGain.gain.linearRampToValueAtTime(perNoteAmp, startTime + 0.38);
    padGain.gain.setValueAtTime(perNoteAmp * 0.85, startTime + Math.max(0.4, durationSec * 0.8));
    padGain.gain.exponentialRampToValueAtTime(0.0001, end);

    filter.connect(padGain);
    padGain.connect(this.synthBus);

    let lastOsc = null;
    for (const midi of midiList) {
      const hz = midiToHz(midi);
      for (const detune of [-4.5, 4.5]) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(hz, startTime);
        osc.detune.setValueAtTime(detune, startTime);
        osc.connect(filter);
        osc.start(startTime);
        osc.stop(end + 0.04);
        lastOsc = osc;
      }
    }

    this.activeNodes.add(padGain);
    if (lastOsc) {
      lastOsc.onended = () => {
        filter.disconnect();
        padGain.disconnect();
        this.activeNodes.delete(padGain);
      };
    }
  }

  #pumpCrystalScheduler() {
    if (!this.synthPlaying || !this.audioCtx) return;
    const ctx = this.audioCtx;
    const secPerBeat = 60 / CRYSTAL_SUITE_BPM;
    const lookaheadSec = 0.85;

    while (true) {
      const loopStartBeat = this.synthLoopIndex * CRYSTAL_SUITE_TOTAL_BEATS;
      let scheduledAny = false;

      for (const [beatOffset, durBeats, melodyNotes, padNotes] of CRYSTAL_SUITE_EVENTS) {
        const absBeat = loopStartBeat + beatOffset;
        if (absBeat < this.synthNextBeatCursor) continue;

        const noteTime = this.synthStartCtxTime + absBeat * secPerBeat;
        if (noteTime > ctx.currentTime + lookaheadSec) {
          return;
        }

        const durSec = durBeats * secPerBeat;
        if (melodyNotes) {
          melodyNotes.forEach((m, idx) => {
            const vel = idx === 0 ? 0.21 : 0.11;
            // Subtle 18ms harp-like roll on dyads/chords for human warmth
            this.#scheduleCelestaNote(m, noteTime + idx * 0.018, durSec, vel);
          });
        }
        if (padNotes) {
          this.#scheduleWarmPadChord(padNotes, noteTime, Math.max(durSec, 2.2 * secPerBeat));
        }

        this.synthNextBeatCursor = absBeat + 0.001;
        scheduledAny = true;
      }

      this.synthLoopIndex += 1;
      const nextLoopTime = this.synthStartCtxTime + this.synthLoopIndex * CRYSTAL_SUITE_TOTAL_BEATS * secPerBeat;
      if (!scheduledAny && nextLoopTime > ctx.currentTime + lookaheadSec) {
        break;
      }
    }
  }

  #startCrystalSynth() {
    this.#ensureAudioGraph();
    if (!this.audioCtx) return;
    this.#stopCrystalSynth();

    this.synthPlaying = true;
    this.synthStartCtxTime = this.audioCtx.currentTime + 0.06;
    this.synthNextBeatCursor = 0;
    this.synthLoopIndex = 0;
    this.#pumpCrystalScheduler();
    this.synthTimer = window.setInterval(() => this.#pumpCrystalScheduler(), 260);
    this.isLoading = false;
    this.#notify();
  }

  #stopCrystalSynth() {
    this.synthPlaying = false;
    if (this.synthTimer) {
      clearInterval(this.synthTimer);
      this.synthTimer = 0;
    }
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore already disconnected voice
      }
    }
    this.activeNodes.clear();
  }

  #smoothFadeIn() {
    if (!this.audioCtx || !this.masterGain) return;
    const now = this.audioCtx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(0.05, now);
    this.masterGain.gain.linearRampToValueAtTime(CONFIG.audio.defaultVolume, now + 0.32);
  }

  #notify(statusText) {
    this.onStateChange?.({
      isPlaying: this.isPlaying,
      isLoading: this.isLoading,
      mode: this.mode,
      trackName: this.trackName,
      statusText,
    });
  }

  async play() {
    this.#ensureAudioGraph();
    this.#smoothFadeIn();

    if (this.mode === 'crystal') {
      this.audioEl.pause();
      if (!this.synthPlaying) {
        this.#startCrystalSynth();
      } else {
        this.#notify();
      }
      return;
    }

    this.#stopCrystalSynth();
    try {
      await this.audioEl.play();
      this.#notify();
    } catch {
      // Autoplay blocked prior to user gesture
    }
  }

  pause() {
    if (this.mode === 'crystal') {
      this.#stopCrystalSynth();
    } else {
      this.audioEl.pause();
    }
    this.#notify();
  }

  async togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  async setTrackMode(nextMode, autoPlay = true) {
    if (nextMode !== 'bgm' && nextMode !== 'crystal' && nextMode !== 'custom') return;
    const wasPlaying = this.isPlaying || autoPlay;

    this.#stopCrystalSynth();
    this.audioEl.pause();
    this.mode = nextMode;

    if (nextMode === 'bgm' && this.audioEl.src !== new URL(CONFIG.audio.defaultTrack, window.location.href).href) {
      this.audioEl.src = CONFIG.audio.defaultTrack;
      this.audioEl.load();
    }

    if (wasPlaying) {
      await this.play();
      this.#notify(`🎵 已切换音源：${this.trackName}`);
    } else {
      this.#notify(`已选择音源：${this.trackName}`);
    }
  }

  async loadCustomFile(file) {
    if (!file) return;
    this.#stopCrystalSynth();
    this.audioEl.pause();

    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }

    const objectUrl = URL.createObjectURL(file);
    this.customObjectUrl = objectUrl;
    this.customTrackName = file.name.replace(/\.[^.]+$/, '');
    this.mode = 'custom';
    this.audioEl.src = objectUrl;
    this.audioEl.load();
    await this.play();
    this.#notify(`🎵 正在播放：${this.customTrackName}`);
  }

  update(dt) {
    let rawEnergy = 0;
    if (this.isPlaying && this.analyser && this.freqData) {
      this.analyser.getByteFrequencyData(this.freqData);
      let sum = 0;
      const bins = Math.min(this.freqData.length, 32);
      for (let i = 1; i < bins; i++) {
        sum += this.freqData[i];
      }
      rawEnergy = Math.min(1.5, sum / ((bins - 1) * 105));
    }
    this.energy = damp(this.energy, rawEnergy, 11, dt);
    return this.energy;
  }

  dispose() {
    this.#stopCrystalSynth();
    this.audioEl.pause();
    if (this.customObjectUrl) URL.revokeObjectURL(this.customObjectUrl);
    this.audioCtx?.close?.().catch(() => {});
  }
}
