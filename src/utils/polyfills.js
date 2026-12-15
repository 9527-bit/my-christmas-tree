/**
 * Same-origin conditional polyfills (Invoker Commands & Popover API),
 * `<dialog closedby="any">` backdrop light-dismiss fallback,
 * declarative `--copy` button handler, and top-layer exit animation helper.
 */

export function initModernWebPolyfills() {
  // Feature detect 'popover' on HTMLElement.prototype (load localized bundle only when missing)
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    import('../../assets/vendor/popover-polyfill.min.js').catch((err) => {
      console.warn('Popover polyfill failed to load:', err);
    });
  }

  // Feature detect 'commandForElement' on HTMLButtonElement.prototype
  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    import('../../assets/vendor/invokers-polyfill.min.js').catch((err) => {
      console.warn('Invoker commands polyfill failed to load:', err);
    });
  }

  initDialogLightDismissFallback();
  initDeclarativeCopyButtons();
}

/**
 * Fallback for `<dialog closedby="any">` in browsers without native `closedBy` (e.g. Safari)
 */
function initDialogLightDismissFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;

  const isOutside = (event, dialog) => {
    const r = dialog.getBoundingClientRect();
    return (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    );
  };

  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = e.target === dialog && isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && e.target === dialog && isOutside(e, dialog)) {
        closeTopLayer(dialog);
      }
      pressedOutside = false;
    });
  }
}

/**
 * Declarative `command="--copy"` clipboard handler with accessible `role="status"` feedback
 */
function initDeclarativeCopyButtons() {
  const timers = new WeakMap();
  let lastAnnounced = '';

  function legacyCopy(text) {
    const previousFocus = document.activeElement;
    const field = Object.assign(document.createElement('textarea'), { value: text });
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
    document.body.append(field);
    field.select();
    try {
      return document.execCommand('copy');
    } finally {
      field.remove();
      previousFocus?.focus?.({ preventScroll: true });
    }
  }

  function report(button, ok) {
    const tip = button.nextElementSibling;
    clearTimeout(timers.get(button));
    button.removeAttribute('data-copied');
    button.removeAttribute('data-failed');

    let message = ok ? 'Copied' : 'Copy failed';
    if (message === lastAnnounced) message += '\u00A0';
    lastAnnounced = message;

    if (tip) tip.textContent = '';
    void button.offsetWidth;
    button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
    if (tip) {
      requestAnimationFrame(() => {
        tip.textContent = message;
      });
    }

    timers.set(
      button,
      setTimeout(() => {
        button.removeAttribute('data-copied');
        button.removeAttribute('data-failed');
        if (tip) tip.textContent = '';
      }, 2200)
    );
  }

  async function copyFromTarget(button, target) {
    if (!button || !target) return;
    const text = target.matches('input, textarea') ? target.value.trim() : target.innerText.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      report(button, true);
    } catch {
      const ok = legacyCopy(text);
      report(button, ok);
    }
  }

  // Register exactly one path so clicks never trigger twice
  if ('CommandEvent' in window) {
    document.addEventListener(
      'command',
      (event) => {
        if (event.command === '--copy') {
          copyFromTarget(event.source, event.target);
        }
      },
      true
    );
  } else {
    document.addEventListener('click', (event) => {
      if (event.defaultPrevented) return;
      const button = event.target.closest?.('button[command="--copy"]');
      if (!button) return;
      const target = document.getElementById(button.getAttribute('commandfor'));
      if (target) copyFromTarget(button, target);
    });
  }
}

let supportsDisplayTransition;

function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

export function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

export async function closeTopLayer(element) {
  if (!element) return;
  const isPopover = element.hasAttribute('popover');
  const isOpen = isPopover ? isPopoverVisible(element) : Boolean(element.open);
  if (!isOpen) return;

  if (!supportsTopLayerExit()) {
    element.setAttribute('data-closing', '');
    const animations = element.getAnimations?.({ subtree: true }) ?? [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => setTimeout(resolve, 420)),
      ]);
    }
    if (!element.hasAttribute('data-closing')) return;
    element.removeAttribute('data-closing');
  }

  if (isPopover && typeof element.hidePopover === 'function') {
    try {
      element.hidePopover();
    } catch {
      // Ignore if already hidden
    }
  } else if (typeof element.close === 'function') {
    element.close();
  }
}

export function isPopoverVisible(element) {
  if (!element) return false;
  try {
    return element.matches(':popover-open');
  } catch {
    return element.classList.contains(':popover-open');
  }
}
