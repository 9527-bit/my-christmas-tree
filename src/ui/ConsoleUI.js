/**
 * Luxury Studio Console (`S` Key Drawer), Native Popover Menu, Toast & Live Telemetry
 * - Uses native `[popover]` + Invoker Commands (`commandfor` / `command`)
 * - Graceful exit animation fallback via `closeTopLayer()` for Safari/Firefox
 * - Keeps ARIA states synchronized (`aria-expanded`, `aria-pressed`)
 * - Debounced centralized `aria-live="polite"` status announcer
 */

import { CONFIG, THEMES } from '../config.js';
import { closeTopLayer, isPopoverVisible } from '../utils/polyfills.js';

export class ConsoleUI {
  constructor({ state, actions }) {
    this.state = state;
    this.actions = actions;

    // Cache DOM elements
    this.el = {
      uiLayer: document.getElementById('ui-layer'),
      menuBtn: document.getElementById('menu-trigger-btn'),
      menuPopover: document.getElementById('menu-popover'),
      consoleBtn: document.getElementById('console-trigger-btn'),
      consoleDrawer: document.getElementById('console-drawer'),
      consoleCloseBtn: document.getElementById('console-close-btn'),
      modeButtons: Array.from(document.querySelectorAll('[data-mode]')),
      themeButtons: Array.from(document.querySelectorAll('[data-theme]')),
      gestureBtn: document.getElementById('gesture-btn'),
      musicBtn: document.getElementById('music-control-btn'),
      fileInput: document.getElementById('file-input'),
      folderInput: document.getElementById('folder-input'),
      musicInput: document.getElementById('music-input'),
      hideUiBtn: document.getElementById('hide-ui-btn'),
      restoreUiBtn: document.getElementById('restore-ui-btn'),
      // Console Studio controls
      textForm: document.getElementById('text-morph-form'),
      textInput: document.getElementById('custom-text-input'),
      bloomSlider: document.getElementById('slider-bloom'),
      bloomValue: document.getElementById('val-bloom'),
      spinSlider: document.getElementById('slider-spin'),
      spinValue: document.getElementById('val-spin'),
      snowSlider: document.getElementById('slider-snow'),
      snowValue: document.getElementById('val-snow'),
      ribbonSlider: document.getElementById('slider-ribbon'),
      ribbonValue: document.getElementById('val-ribbon'),
      audioSlider: document.getElementById('slider-audio'),
      audioValue: document.getElementById('val-audio'),
      photoPrevBtn: document.getElementById('photo-prev-btn'),
      photoNextBtn: document.getElementById('photo-next-btn'),
      photoRandomBtn: document.getElementById('photo-random-btn'),
      photoCountLabel: document.getElementById('photo-count-label'),
      resetBtn: document.getElementById('reset-defaults-btn'),
      // Telemetry & feedback
      statFps: document.getElementById('stat-fps'),
      statCalls: document.getElementById('stat-calls'),
      statParticles: document.getElementById('stat-particles'),
      statPhotos: document.getElementById('stat-photos'),
      toast: document.getElementById('status-toast'),
      srAnnouncer: document.getElementById('sr-announcer'),
    };

    this.toastTimer = 0;
    this.announceTimer = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;

    this.#bindPopoverSync();
    this.#bindControls();
    this.syncSlidersFromState();
    this.syncModeButtons(state.mode);
    this.syncThemeButtons(state.theme);
  }

  #bindPopoverSync() {
    // Sync aria-expanded and active styling on native toggle events (works with invokers-polyfill too)
    this.el.menuPopover?.addEventListener('toggle', (e) => {
      const open = e.newState === 'open';
      this.el.menuBtn?.setAttribute('aria-expanded', String(open));
      this.el.menuBtn?.classList.toggle('is-active', open);
    });

    this.el.consoleDrawer?.addEventListener('toggle', (e) => {
      const open = e.newState === 'open';
      this.el.consoleBtn?.setAttribute('aria-expanded', String(open));
      this.el.consoleBtn?.classList.toggle('is-active', open);
    });

    // Explicit close button returns focus to trigger control (accessibility best practice)
    this.el.consoleCloseBtn?.addEventListener('click', async () => {
      await closeTopLayer(this.el.consoleDrawer);
      this.el.consoleBtn?.focus();
    });
  }

  #bindControls() {
    // Mode switcher buttons (bottom bar & console quick pills)
    this.el.modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode;
        if (mode === 'FOCUS_RANDOM') {
          this.actions.focusRandom();
        } else if (mode === 'TEXT') {
          const text = this.el.textInput?.value.trim() || this.state.customText;
          this.actions.sculptText(text);
        } else {
          this.actions.setMode(mode);
        }
      });
    });

    // Theme preset buttons
    this.el.themeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.setTheme(btn.dataset.theme);
      });
    });

    // Popover action menu items
    this.el.gestureBtn?.addEventListener('click', () => {
      closeTopLayer(this.el.menuPopover);
      this.actions.toggleGesture();
    });

    this.el.musicBtn?.addEventListener('click', () => {
      this.actions.toggleMusic();
    });

    this.el.hideUiBtn?.addEventListener('click', () => {
      closeTopLayer(this.el.menuPopover);
      this.actions.toggleUiHidden();
    });

    this.el.restoreUiBtn?.addEventListener('click', () => {
      this.actions.toggleUiHidden(false);
    });

    // File uploads
    const handlePhotos = (e) => {
      const count = this.actions.addPhotoFiles(e.target.files);
      if (count > 0) {
        this.showToast(`Added ${count} photo${count > 1 ? 's' : ''} to the tree`);
      }
      e.target.value = '';
      closeTopLayer(this.el.menuPopover);
    };
    this.el.fileInput?.addEventListener('change', handlePhotos);
    this.el.folderInput?.addEventListener('change', handlePhotos);

    this.el.musicInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this.actions.uploadMusic(file);
      e.target.value = '';
      closeTopLayer(this.el.menuPopover);
    });

    // Custom 3D Text Sculptor form
    this.el.textForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = this.el.textInput?.value.trim();
      if (!raw) return;
      this.actions.sculptText(raw);
    });

    // Sliders
    const bindSlider = (input, outEl, key, formatFn) => {
      if (!input) return;
      input.addEventListener('input', () => {
        const val = parseFloat(input.value);
        this.state.settings[key] = val;
        if (outEl) outEl.textContent = formatFn(val);
      });
    };

    bindSlider(this.el.bloomSlider, this.el.bloomValue, 'bloomStrength', (v) => v.toFixed(2));
    bindSlider(this.el.spinSlider, this.el.spinValue, 'autoSpinSpeed', (v) => `${v.toFixed(2)}×`);
    bindSlider(this.el.snowSlider, this.el.snowValue, 'snowDensity', (v) => `${Math.round(v * 100)}%`);
    bindSlider(this.el.ribbonSlider, this.el.ribbonValue, 'ribbonGlow', (v) => `${Math.round(v * 100)}%`);
    bindSlider(this.el.audioSlider, this.el.audioValue, 'audioReactivity', (v) => `${Math.round(v * 100)}%`);

    // Photo carousel controls
    this.el.photoPrevBtn?.addEventListener('click', () => this.actions.cyclePhoto(-1));
    this.el.photoNextBtn?.addEventListener('click', () => this.actions.cyclePhoto(1));
    this.el.photoRandomBtn?.addEventListener('click', () => this.actions.focusRandom());

    // Reset defaults
    this.el.resetBtn?.addEventListener('click', () => {
      this.actions.resetDefaults();
      this.syncSlidersFromState();
      this.showToast('Restored default luxury settings');
    });
  }

  toggleConsole() {
    const drawer = this.el.consoleDrawer;
    if (!drawer) return;
    if (isPopoverVisible(drawer)) {
      closeTopLayer(drawer);
    } else if (typeof drawer.showPopover === 'function') {
      drawer.showPopover();
    }
  }

  isConsoleOpen() {
    return isPopoverVisible(this.el.consoleDrawer);
  }

  closeConsole() {
    return closeTopLayer(this.el.consoleDrawer);
  }

  setUiHidden(hidden) {
    document.body.classList.toggle('is-ui-hidden', hidden);
    if (hidden) {
      closeTopLayer(this.el.menuPopover);
      closeTopLayer(this.el.consoleDrawer);
    }
    this.announce(hidden ? 'Interface hidden. Press H to restore.' : 'Interface restored.');
  }

  syncSlidersFromState() {
    const s = this.state.settings;
    if (this.el.bloomSlider) {
      this.el.bloomSlider.value = String(s.bloomStrength);
      this.el.bloomValue.textContent = s.bloomStrength.toFixed(2);
    }
    if (this.el.spinSlider) {
      this.el.spinSlider.value = String(s.autoSpinSpeed);
      this.el.spinValue.textContent = `${s.autoSpinSpeed.toFixed(2)}×`;
    }
    if (this.el.snowSlider) {
      this.el.snowSlider.value = String(s.snowDensity);
      this.el.snowValue.textContent = `${Math.round(s.snowDensity * 100)}%`;
    }
    if (this.el.ribbonSlider) {
      this.el.ribbonSlider.value = String(s.ribbonGlow);
      this.el.ribbonValue.textContent = `${Math.round(s.ribbonGlow * 100)}%`;
    }
    if (this.el.audioSlider) {
      this.el.audioSlider.value = String(s.audioReactivity);
      this.el.audioValue.textContent = `${Math.round(s.audioReactivity * 100)}%`;
    }
    if (this.el.textInput) {
      this.el.textInput.value = this.state.customText;
    }
  }

  syncModeButtons(activeMode) {
    this.el.modeButtons.forEach((btn) => {
      const m = btn.dataset.mode;
      const isMatch = m === activeMode || (m === 'FOCUS_RANDOM' && activeMode === 'FOCUS');
      btn.setAttribute('aria-pressed', String(isMatch));
      btn.classList.toggle('is-selected', isMatch);
    });
  }

  syncThemeButtons(activeTheme) {
    const theme = THEMES[activeTheme] ?? THEMES.champagne;
    document.documentElement.style.setProperty('--accent', theme.uiAccent);
    document.documentElement.style.setProperty('--accent-strong', theme.uiAccentStrong);

    this.el.themeButtons.forEach((btn) => {
      const match = btn.dataset.theme === activeTheme;
      btn.setAttribute('aria-pressed', String(match));
      btn.classList.toggle('is-selected', match);
    });
  }

  updateMusicState({ isPlaying, isLoading, statusText }) {
    const btn = this.el.musicBtn;
    if (!btn) return;
    if (isLoading) {
      btn.textContent = '⏳ Loading Audio...';
    } else if (isPlaying) {
      btn.textContent = '⏸ Pause Music';
      btn.classList.add('is-playing');
    } else {
      btn.textContent = '▶ Play Music';
      btn.classList.remove('is-playing');
    }
    if (statusText) this.showToast(statusText);
  }

  updateGestureState({ running, loading, text, isError }) {
    const btn = this.el.gestureBtn;
    if (btn) {
      if (loading) btn.textContent = '⏳ Loading AI Model...';
      else if (running) btn.textContent = '🚫 Disable AI Gesture';
      else btn.textContent = '📷 Enable AI Gesture';
    }
    if (isError || running) {
      this.showToast(text);
    }
  }

  updatePhotoCount(count) {
    if (this.el.photoCountLabel) {
      this.el.photoCountLabel.textContent = `${count} framed`;
    }
    if (this.el.statPhotos) {
      this.el.statPhotos.textContent = String(count);
    }
  }

  setStaticParticleCount(totalParticles) {
    if (this.el.statParticles) {
      this.el.statParticles.textContent = totalParticles.toLocaleString();
    }
  }

  updateTelemetry(dt, drawCalls) {
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.4) {
      const fps = Math.round(this.fpsFrames / this.fpsAccum);
      if (this.el.statFps) this.el.statFps.textContent = String(fps);
      if (this.el.statCalls) this.el.statCalls.textContent = String(drawCalls);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
  }

  showToast(message, durationMs = 2400) {
    if (!this.el.toast || !message) return;
    this.el.toast.textContent = message;
    this.el.toast.classList.add('is-visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.remove('is-visible');
    }, durationMs);
    this.announce(message);
  }

  announce(message) {
    if (!this.el.srAnnouncer) return;
    clearTimeout(this.announceTimer);
    this.announceTimer = setTimeout(() => {
      this.el.srAnnouncer.textContent = message;
    }, 180);
  }
}
