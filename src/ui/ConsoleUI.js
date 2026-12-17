/**
 * Luxury Particle Studio Console (`S` Key Drawer), Quick Particle Color & Size Popover,
 * Hi-Fi Dual-Engine Audio Track Switcher, Gift Share Modal (`<dialog>`) & Live Telemetry
 */

import { PARTICLE_COLOR_PRESETS, THEMES } from '../config.js';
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
      colorTriggerBtn: document.getElementById('color-trigger-btn'),
      colorPopover: document.getElementById('color-popover'),
      colorPillSwatch: document.getElementById('color-pill-swatch'),
      colorPillName: document.getElementById('color-pill-name'),
      modeButtons: Array.from(document.querySelectorAll('[data-mode]')),
      themeButtons: Array.from(document.querySelectorAll('[data-theme]')),
      colorPresetButtons: Array.from(document.querySelectorAll('[data-color-preset]')),
      colorInputs: Array.from(document.querySelectorAll('[data-particle-color]')),
      colorHexLabels: Array.from(document.querySelectorAll('[data-color-hex]')),
      rainbowToggles: Array.from(document.querySelectorAll('[data-particle-rainbow]')),
      scaleSliders: Array.from(document.querySelectorAll('[data-particle-scale-slider]')),
      scaleValues: Array.from(document.querySelectorAll('[data-particle-scale-val]')),
      audioTrackButtons: Array.from(document.querySelectorAll('[data-audio-track]')),
      drawerTrackStatus: document.getElementById('drawer-track-status'),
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
    this.syncThemeButtons(state.theme);
    this.syncParticleColorControls();
    this.syncAudioTrackButtons(state.audioMode);
  }

  #bindOverlaySync() {
    this.el.menuPopover?.addEventListener('toggle', (e) => {
      const open = e.newState === 'open';
      this.el.menuBtn?.setAttribute('aria-expanded', String(open));
      this.el.menuBtn?.classList.toggle('is-active', open);
    });

    this.el.colorPopover?.addEventListener('toggle', (e) => {
      const open = e.newState === 'open';
      this.el.colorTriggerBtn?.setAttribute('aria-expanded', String(open));
      this.el.colorTriggerBtn?.classList.toggle('is-active', open);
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

    this.el.themeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.setTheme(btn.dataset.theme);
      });
    });

    this.el.colorPresetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.applyColorPreset(btn.dataset.colorPreset);
      });
    });

    this.el.colorInputs.forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.particleColor;
        this.actions.setParticleColors({
          [key]: input.value,
          rainbow: false,
          silent: true,
        });
      });
    });

    this.el.rainbowToggles.forEach((toggle) => {
      toggle.addEventListener('change', () => {
        this.actions.setParticleColors({
          rainbow: toggle.checked,
          silent: false,
          label: toggle.checked ? '幻彩极光流' : '自定义双色渐变',
        });
      });
    });

    this.el.scaleSliders.forEach((slider) => {
      slider.addEventListener('input', () => {
        const val = parseFloat(slider.value);
        this.state.settings.particleScale = val;
        this.el.scaleSliders.forEach((s) => {
          if (s !== slider) s.value = String(val);
        });
        this.el.scaleValues.forEach((out) => {
          out.textContent = `${val.toFixed(2)}×`;
        });
      });
    });

    this.el.audioTrackButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const trackMode = btn.dataset.audioTrack;
        this.syncAudioTrackButtons(trackMode);
        this.actions.selectAudioTrack(trackMode);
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
      const res = await this.actions.addPhotoFiles(files);
      const total = typeof res === 'number' ? res : res?.total || 0;
      const liveCount = typeof res === 'object' ? res?.liveCount || 0 : 0;
      const unsupportedHeic = typeof res === 'object' ? res?.unsupportedHeicCount || 0 : 0;
      if (total > 0) {
        this.showToast(
          liveCount > 0
            ? `已导入 ${total} 张相框（含 ${liveCount} 张 ◉ 实况动态照片）`
            : `已导入 ${total} 张优化照片`
        );
      } else if (unsupportedHeic > 0) {
        this.showToast(
          '当前浏览器无法解码单独的 HEIC 原图，请同时选中同名 .MOV 实况视频，或在相册点「存储为视频」后上传',
          4600
        );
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
      this.showToast('已恢复默认粒子与灯光参数');
    });
  }

  #bindGiftModal() {
    const dialog = this.el.shareDialog;
    if (!dialog) return;

    this.el.giftTriggerBtn?.addEventListener('click', () => {
      this.#prepareGiftForm();
      if (!dialog.open) dialog.showModal();
    });

    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });

    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeTopLayer(dialog);
    });

    this.el.shareCloseBtn?.addEventListener('click', () => {
      closeTopLayer(dialog);
    });

    this.el.giftPhotos?.addEventListener('change', () => {
      const rawFiles = Array.from(this.el.giftPhotos.files || []);
      const stems = new Set(rawFiles.map((f) => f.name.replace(/\.[^.]+$/, '').toLowerCase()));
      const n = Math.min(6, stems.size);
      const hasVid = rawFiles.some((f) => f.type.startsWith('video/') || /\.(mov|mp4|webm)$/i.test(f.name));
      if (this.el.giftPhotosHint) {
        this.el.giftPhotosHint.textContent =
          n > 0
            ? `已选 ${n} 组相框${hasVid ? '（含 ◉ 实况动态）' : '（安卓实况自动识别）'}`
            : '最多 6 张 · 安卓实况直传 / iPhone 实况点「存储为视频」上传';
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
          title: to ? `送给 ${to} 的 3D 粒子圣诞树礼物` : '3D 星光粒子圣诞树礼物',
          text: this.el.giftMessage?.value.trim() || '快来拆开你的专属 3D 圣诞树礼物！',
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
        '愿星光与温暖伴你度过美好的圣诞与新年！';
      const files = this.el.giftPhotos?.files || [];

      btn.disabled = true;
      const originalText = btn.textContent;
      btn.textContent = files.length > 0 ? '正在上传照片并打包礼物...' : '正在生成礼物链接...';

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
          const mediaSummary = res.photoCount
            ? `（含 ${res.photoCount} 张相框${res.liveCount ? ` · ${res.liveCount} 张 ◉ 实况` : ''}）`
            : '';
          this.showToast(
            res.cloudBacked ? `礼物链接已就绪${mediaSummary}！` : '专属分享链接已生成！'
          );
        } else {
          this.showToast(res.error || '无法生成礼物链接，请稍后重试');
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
        ? `致 ${gift.recipient}`
        : '送你一份圣诞星光礼物';
    }
    if (this.el.unwrapMessage) {
      this.el.unwrapMessage.textContent =
        gift.message || '愿星光、温暖与喜悦伴你度过这个圣诞节！';
    }
    if (this.el.unwrapSender) {
      this.el.unwrapSender.textContent = gift.sender ? `— 来自 ${gift.sender}` : '— 圣诞快乐';
    }

    overlay.hidden = false;
    requestAnimationFrame(() => overlay.classList.add('is-visible'));

    const handleOpen = () => {
      this.el.unwrapBtn?.removeEventListener('click', handleOpen);
      overlay.classList.remove('is-visible');
      setTimeout(() => {
        overlay.hidden = true;
      }, 480);

      if (this.el.giftBanner && this.el.giftBannerText) {
        const prefix = gift.recipient ? `致 ${gift.recipient}：` : '';
        const suffix = gift.sender ? ` —— ${gift.sender}` : '';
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
      closeTopLayer(this.el.colorPopover);
      closeTopLayer(this.el.consoleDrawer);
    }
    this.announce(hidden ? '界面已隐藏，按 H 键恢复显示。' : '界面已恢复显示。');
  }

  syncSlidersFromState() {
    const s = this.state.settings;
    this.el.scaleSliders.forEach((slider) => {
      slider.value = String(s.particleScale);
    });
    this.el.scaleValues.forEach((out) => {
      out.textContent = `${s.particleScale.toFixed(2)}×`;
    });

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

  syncParticleColorControls() {
    const { colorA, colorB, rainbow } = this.state.particleColors;
    const lowerA = colorA.toLowerCase();
    const lowerB = colorB.toLowerCase();

    this.el.colorInputs.forEach((input) => {
      const val = input.dataset.particleColor === 'colorB' ? lowerB : lowerA;
      if (input.value.toLowerCase() !== val) {
        input.value = val;
      }
    });

    this.el.colorHexLabels.forEach((lbl) => {
      const val = lbl.dataset.colorHex === 'colorB' ? lowerB : lowerA;
      lbl.textContent = val.toUpperCase();
    });

    this.el.rainbowToggles.forEach((toggle) => {
      toggle.checked = Boolean(rainbow);
    });

    if (this.el.colorPillSwatch) {
      this.el.colorPillSwatch.style.background = rainbow
        ? 'conic-gradient(#38f9d7, #60a5fa, #c084fc, #ff75b5, #ffd166, #38f9d7)'
        : `linear-gradient(135deg, ${lowerA}, ${lowerB})`;
    }

    let matchedLabel = rainbow ? '幻彩极光流' : '自定义双色';
    this.el.colorPresetButtons.forEach((btn) => {
      const preset = PARTICLE_COLOR_PRESETS.find((p) => p.id === btn.dataset.colorPreset);
      const match = Boolean(
        preset &&
          (preset.rainbow
            ? rainbow
            : !rainbow &&
              preset.colorA.toLowerCase() === lowerA &&
              preset.colorB.toLowerCase() === lowerB)
      );
      if (match && preset) matchedLabel = preset.label;
      btn.setAttribute('aria-pressed', String(match));
      btn.classList.toggle('is-selected', match);
    });

    if (this.el.colorPillName) {
      this.el.colorPillName.textContent = matchedLabel;
    }
  }

  syncThemeButtons(activeTheme) {
    const theme = THEMES[activeTheme] ?? THEMES.aurora;
    document.documentElement.style.setProperty('--accent', theme.uiAccent);
    document.documentElement.style.setProperty('--accent-strong', theme.uiAccentStrong);

    this.el.themeButtons.forEach((btn) => {
      const match = btn.dataset.theme === activeTheme;
      btn.setAttribute('aria-pressed', String(match));
      btn.classList.toggle('is-selected', match);
    });
  }

  syncAudioTrackButtons(activeAudioMode) {
    this.el.audioTrackButtons.forEach((btn) => {
      const match = btn.dataset.audioTrack === activeAudioMode;
      btn.setAttribute('aria-pressed', String(match));
      btn.classList.toggle('is-selected', match);
      btn.classList.toggle('is-track-selected', match);
    });
  }

  updateMusicState({ isPlaying, isLoading, mode, trackName, statusText }) {
    if (mode) this.syncAudioTrackButtons(mode);
    const btn = this.el.musicBtn;
    if (btn) {
      if (isLoading) {
        btn.textContent = '⏳ 音频缓冲中...';
      } else if (isPlaying) {
        btn.textContent = '⏸ 暂停背景音乐';
        btn.classList.add('is-playing');
      } else {
        btn.textContent = '▶ 播放背景音乐';
        btn.classList.remove('is-playing');
      }
    }
    if (this.el.drawerTrackStatus) {
      this.el.drawerTrackStatus.textContent = isPlaying ? `播放中 · ${trackName}` : '已暂停';
    }
    if (statusText) this.showToast(statusText);
  }

  updateGestureState({ running, loading, text, isError }) {
    const btn = this.el.gestureBtn;
    if (btn) {
      if (loading) btn.textContent = '⏳ 正在加载 AI 模型...';
      else if (running) btn.textContent = '🚫 关闭 AI 手势';
      else btn.textContent = '📷 开启 AI 手势';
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
