/**
 * Conditional modern-web polyfills (Invoker Commands & Popover API)
 * and top-layer exit animation fallback for browsers lacking `overlay`
 * or discrete `display` transitions.
 */

export function initModernWebPolyfills() {
  // Feature detect 'popover' on HTMLElement.prototype
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch((err) => {
      console.warn('Popover polyfill failed to load:', err);
    });
  }

  // Feature detect 'commandForElement' on HTMLButtonElement.prototype
  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    import('https://esm.run/invokers-polyfill').catch((err) => {
      console.warn('Invoker commands polyfill failed to load:', err);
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

/**
 * Gracefully close a `[popover]` or `<dialog>` with exit animation fallback
 * when native top-layer exit transitions are unsupported.
 */
export async function closeTopLayer(element) {
  if (!element) return;
  const isPopover = element.hasAttribute('popover');
  const isOpen = isPopover
    ? element.matches(':popover-open') || element.classList.contains(':popover-open')
    : element.open;

  if (!isOpen) return;

  if (!supportsTopLayerExit()) {
    element.setAttribute('data-closing', '');
    const animations = element.getAnimations?.({ subtree: true }) ?? [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => setTimeout(resolve, 450)),
      ]);
    }
    if (!element.hasAttribute('data-closing')) return;
    element.removeAttribute('data-closing');
  }

  if (isPopover && typeof element.hidePopover === 'function') {
    try {
      element.hidePopover();
    } catch {
      // Ignore if already closed
    }
  } else if (typeof element.close === 'function') {
    element.close();
  }
}

export function isPopoverVisible(element) {
  if (!element) return false;
  try {
    if (element.matches(':popover-open')) return true;
  } catch {
    // Fallback for browsers lacking :popover-open
  }
  return element.classList.contains(':popover-open');
}
