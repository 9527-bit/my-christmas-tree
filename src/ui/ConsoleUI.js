/**
 * Luxury Studio Console (`S` Key Drawer), Gift Share Modal (`<dialog>`),
 * Ceremonial Gift Unwrap Card, Poster Export Trigger, Popover Menu & Live Telemetry
 */

import { SCENIC_PRESETS, THEMES } from '../config.js';
import { closeTopLayer, isPopoverVisible } from '../utils/polyfills.js';

export class ConsoleUI {
  constructor({ state, actions }) {
    this.state = state;
    this.actions = actions;

    this.el = {
      menuBtn: document.getElementById('menu-trigger-btn'),
      menuPopover: document.getElementById('menu-popover'),
      consoleBtn: document.getElementById('console-trigger-btn'),
      consoleDrawer: document.getElementById('console-drawer'),
      consoleCloseBtn: document.getElementById('console-close-btn'),
      giftTriggerBtn: document.getElementById('gift-trigger-btn'),
      menuGiftBtn: document.getElementById('menu-gift-btn'),
      posterBtn: document.getElementById('poster-btn'),
      lightUpPill: document.getElementById('lightup-pill'),
      lightUpCount: document.getElementById('lightup-count'),
      scenicTriggerBtn: document.getElementById('scenic-trigger-btn'),
      scenicPopover: document.getElementById('scenic-popover'),
      scenicPillIcon: document.getElementById('scenic-pill-icon'),
      scenicPillName: document.getElementById('scenic-pill-name'),
      modeButtons: Array.from(document.querySelectorAll('[data-mode]')),
      scenicButtons: Array.from(document.querySelectorAll('[data-scenic]')),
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
      // Gift Creation Modal (`<dialog>`)
      shareDialog: document.getElementById('share-dialog'),
      shareCloseBtn: document.getElementById('share-close-btn'),
      giftForm: document.getElementById('gift-create-form'),
      giftRecipient: document.getElementById('gift-recipient'),
      giftSender: document.getElementById('gift-sender'),
      giftWord: document.getElementById('gift-sculpt-word'),
      giftMessage: document.getElementById('gift-message'),
      giftPhotos: document.getElementById('gift-photos-input'),
      giftPhotosHint: document.getElementById('gift-photos-count'),
      giftSubmitBtn: document.getElementById('gift-submit-btn'),
      shareResultBox: document.getElementById('share-result-box'),
      shareUrlInput: document.getElementById('share-url-input'),
      nativeShareBtn: document.getElementById('native-share-btn'),
      // Ceremonial Gift Unwrap Card & Banner
      unwrapOverlay: document.getElementById('gift-unwrap-overlay'),
      unwrapTitle: document.getElementById('unwrap-title'),
      unwrapMessage: document.getElementById('unwrap-message'),
      unwrapSender: document.getElementById('unwrap-sender'),
      unwrapBtn: document.getElementById('unwrap-open-btn'),
      giftBanner: document.getElementById('gift-wish-banner'),
      giftBannerText: document.getElementById('gift-wish-text'),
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

    this.#bindOverlaySync();
    this.#bindControls();
    this.#bindGiftModal();
    this.syncSlidersFromState();
    this.syncModeButtons(state.mode);
    this.syncScenicButtons(state.scenicStyle);
    this.syncThemeButtons(state.theme);
  }

  #bindOverlaySync() {
    this.el.menuPopover?.addEventListener('toggle', (e) => {
      const open = e.newState === 'open';
      this.el.menuBtn?.setAttribute('aria-expanded', String(open));
      this.el.menuBtn?.classList.toggle('is-active', open);
    });

    this.el.scenicPopover?.addEventListener('toggle', (e) => {
      const open = e.newState === 'open';
      this.el.scenicTriggerBtn?.setAttribute('aria-expanded', String(open));
      this.el.scenicTriggerBtn?.classList.toggle('is-active', open);
    });

    this.el.consoleDrawer?.addEventListener('toggle', (e) => {
      const open = e.newState === 'open';
      this.el.consoleBtn?.setAttribute('aria-expanded', String(open));
      this.el.consoleBtn?.classList.toggle('is-active', open);
    });

    this.el.consoleCloseBtn?.addEventListener('click', async () => {
      await closeTopLayer(this.el.consoleDrawer);
      this.el.consoleBtn?.focus();
    });
  }

  #bindControls() {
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

    this.el.scenicButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.setScenicStyle(btn.dataset.scenic);
        if (window.innerWidth <= 580 && btn.closest('#scenic-popover')) {
          closeTopLayer(this.el.scenicPopover);
        }
      });
    });

    this.el.themeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.setTheme(btn.dataset.theme);
      });
    });

    this.el.gestureBtn?.addEventListener('click', () => {
      closeTopLayer(this.el.menuPopover);
      this.actions.toggleGesture();
    });

    this.el.musicBtn?.addEventListener('click', () => {
      this.actions.toggleMusic();
    });

    this.el.posterBtn?.addEventListener('click', () => {
      closeTopLayer(this.el.menuPopover);
      this.actions.savePoster();
    });

    this.el.menuGiftBtn?.addEventListener('click', () => {
      closeTopLayer(this.el.menuPopover);
      this.openGiftModal();
    });

    this.el.lightUpPill?.addEventListener('click', () => {
      this.actions.triggerLightUp();
    });

    this.el.hideUiBtn?.addEventListener('click', () => {
      closeTopLayer(this.el.menuPopover);
      this.actions.toggleUiHidden();
    });

    this.el.restoreUiBtn?.addEventListener('click', () => {
      this.actions.toggleUiHidden(false);
    });

    const handlePhotos = async (e) => {
      const files = e.target.files;
      closeTopLayer(this.el.menuPopover);
      const count = await this.actions.addPhotoFiles(files);
      if (count > 0) {
        this.showToast(`Added ${count} optimized photo${count > 1 ? 's' : ''}`);
      }
      e.target.value = '';
    };
    this.el.fileInput?.addEventListener('change', handlePhotos);
    this.el.folderInput?.addEventListener('change', handlePhotos);

    this.el.musicInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this.actions.uploadMusic(file);
      e.target.value = '';
      closeTopLayer(this.el.menuPopover);
    });

    this.el.textForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = this.el.textInput?.value.trim();
      if (!raw) return;
      this.actions.sculptText(raw);
    });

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

    this.el.photoPrevBtn?.addEventListener('click', () => this.actions.cyclePhoto(-1));
    this.el.photoNextBtn?.addEventListener('click', () => this.actions.cyclePhoto(1));
    this.el.photoRandomBtn?.addEventListener('click', () => this.actions.focusRandom());

    this.el.resetBtn?.addEventListener('click', () => {
      this.actions.resetDefaults();
      this.syncSlidersFromState();
      this.showToast('已恢复默认置景参数');
    });
  }

  #bindGiftModal() {
    const dialog = this.el.shareDialog;
    if (!dialog) return;

    // Pre-fill current custom 3D word whenever dialog opens
    this.el.giftTriggerBtn?.addEventListener('click', () => {
      this.#prepareGiftForm();
      if (!dialog.open) dialog.showModal();
    });

    // Reset returnValue on close (dialog best practice)
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });

    // Route native Esc cancel through smooth top-layer exit helper
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeTopLayer(dialog);
    });

    this.el.shareCloseBtn?.addEventListener('click', () => {
      closeTopLayer(dialog);
    });

    this.el.giftPhotos?.addEventListener('change', () => {
      const n = Math.min(6, this.el.giftPhotos.files?.length || 0);
      if (this.el.giftPhotosHint) {
        this.el.giftPhotosHint.textContent =
          n > 0 ? `${n} photo${n > 1 ? 's' : ''} selected (auto-compressed)` : 'Up to 6 photos (optional)';
      }
    });

    if (this.el.nativeShareBtn && !navigator.share) {
      this.el.nativeShareBtn.hidden = true;
    }
    this.el.nativeShareBtn?.addEventListener('click', () => {
      const url = this.el.shareUrlInput?.value;
      const to = this.el.giftRecipient?.value.trim();
      if (!url || !navigator.share) return;
      navigator
        .share({
          title: to ? `A Christmas Tree Gift for ${to}` : 'Grand Luxury Christmas Tree Gift',
          text: this.el.giftMessage?.value.trim() || 'Unwrap your 3D Christmas Tree gift!',
          url,
        })
        .catch(() => {});
    });

    this.el.giftForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = this.el.giftSubmitBtn;
      if (!btn || btn.disabled) return;

      const recipient = this.el.giftRecipient?.value.trim() || '';
      const sender = this.el.giftSender?.value.trim() || '';
      const sculptText = this.el.giftWord?.value.trim() || recipient || this.state.customText;
      const message =
        this.el.giftMessage?.value.trim() ||
        'Wishing you starlight, warmth, and magic this Christmas & New Year!';
      const files = this.el.giftPhotos?.files || [];

      btn.disabled = true;
      const originalText = btn.textContent;
      btn.textContent = files.length > 0 ? 'Uploading & Wrapping Gift...' : 'Wrapping Gift Link...';

      try {
        const res = await this.actions.createGiftLink({
          recipient,
          sender,
          message,
          sculptText,
          files,
        });

        if (res.ok && res.url) {
          if (this.el.shareUrlInput) this.el.shareUrlInput.value = res.url;
          if (this.el.shareResultBox) this.el.shareResultBox.hidden = false;
          this.showToast(
            res.cloudBacked
              ? `Gift link ready${res.photoCount ? ` (${res.photoCount} cloud photos)` : ''}!`
              : 'Shareable link generated!'
          );
        } else {
          this.showToast(res.error || 'Could not create gift link');
        }
      } finally {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    });
  }

  #prepareGiftForm() {
    if (this.el.giftWord && !this.el.giftWord.value) {
      this.el.giftWord.value = this.state.customText;
    }
  }

  openGiftModal() {
    if (!this.el.shareDialog) return;
    this.#prepareGiftForm();
    if (!this.el.shareDialog.open) {
      this.el.shareDialog.showModal();
    }
  }

  showGiftUnwrapScreen(gift, onUnwrap) {
    const overlay = this.el.unwrapOverlay;
    if (!overlay) {
      onUnwrap?.();
      return;
    }

    if (this.el.unwrapTitle) {
      this.el.unwrapTitle.textContent = gift.recipient
        ? `For ${gift.recipient}`
        : 'A Holiday Gift For You';
    }
    if (this.el.unwrapMessage) {
      this.el.unwrapMessage.textContent =
        gift.message || 'Wishing you starlight, warmth, and joy this Christmas!';
    }
    if (this.el.unwrapSender) {
      this.el.unwrapSender.textContent = gift.sender ? `— From ${gift.sender}` : '— Merry Christmas';
    }

    overlay.hidden = false;
    requestAnimationFrame(() => overlay.classList.add('is-visible'));

    const handleOpen = () => {
      this.el.unwrapBtn?.removeEventListener('click', handleOpen);
      overlay.classList.remove('is-visible');
      setTimeout(() => {
        overlay.hidden = true;
      }, 480);

      // Keep a delicate floating wish pill visible on the main stage
      if (this.el.giftBanner && this.el.giftBannerText) {
        const prefix = gift.recipient ? `To ${gift.recipient}: ` : '';
        const suffix = gift.sender ? ` — ${gift.sender}` : '';
        this.el.giftBannerText.textContent = `${prefix}“${gift.message}”${suffix}`;
        this.el.giftBanner.hidden = false;
      }

      onUnwrap?.();
    };

    this.el.unwrapBtn?.addEventListener('click', handleOpen);
  }

  updateLightUpCount(count) {
    if (!count || !this.el.lightUpCount) return;
    this.el.lightUpCount.textContent = `#${Number(count).toLocaleString()}`;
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
      closeTopLayer(this.el.scenicPopover);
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

  syncScenicButtons(activeScenicId) {
    const preset = SCENIC_PRESETS[activeScenicId] ?? SCENIC_PRESETS.heritage;
    if (this.el.scenicPillIcon) this.el.scenicPillIcon.textContent = preset.icon;
    if (this.el.scenicPillName) this.el.scenicPillName.textContent = preset.label;

    this.el.scenicButtons.forEach((btn) => {
      const match = btn.dataset.scenic === preset.id;
      btn.setAttribute('aria-pressed', String(match));
      btn.classList.toggle('is-selected', match);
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
      btn.textContent = '⏳ Buffering Audio...';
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
      this.el.photoCountLabel.textContent = `已挂载 ${count} 张`;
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
