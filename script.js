(() => {
  'use strict';
  if (window.__antiRedirectHardened) return;
  window.__antiRedirectHardened = true;

  const ORIGIN = location.origin;
  const isExternal = (href) => {
    try {
      const u = new URL(href, location.href);
      return u.protocol.startsWith('http') && u.origin !== ORIGIN;
    } catch {
      return false;
    }
  };

  const blockOpen = () => null;
  try {
    Object.defineProperty(window, 'open', {
      value: blockOpen,
      writable: false,
      configurable: false,
    });
  } catch {
    window.open = blockOpen;
  }

  for (const fn of ['assign', 'replace']) {
    try {
      const orig = Location.prototype[fn];
      Object.defineProperty(Location.prototype, fn, {
        value(url) {
          if (isExternal(url)) {
            console.warn('[AntiRedirect] Blocked location.' + fn + ':', url);
            return;
          }
          return orig.call(this, url);
        },
      });
    } catch {}
  }

  window.navigation?.addEventListener('navigate', (e) => {
    const url = e.destination?.url;
    if (url && isExternal(url) && e.cancelable && (!e.userInitiated || e.navigationType === 'replace')) {
      e.preventDefault();
    }
  });

  const killEvent = (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    const a = target.closest('a[href]');
    if (a && isExternal(a.href)) {
      const r = a.getBoundingClientRect();
      const giant = r.width >= innerWidth * 0.6 && r.height >= innerHeight * 0.6;
      const untrustedOrBlank = !e.isTrusted || a.target === '_blank' || a.hasAttribute('download');
      const modKey = e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1;
      if ((giant || untrustedOrBlank) && !modKey) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }
    }

    const s = getComputedStyle(target);
    const r = target.getBoundingClientRect();
    const isOverlay =
      (s.position === 'fixed' || s.position === 'absolute') &&
      parseFloat(s.zIndex || 0) >= 999 &&
      r.width >= innerWidth * 0.75 &&
      r.height >= innerHeight * 0.75 &&
      (parseFloat(s.opacity) <= 0.2 || s.visibility === 'hidden' || s.pointerEvents === 'none' === false && parseFloat(s.opacity) === 0);

    if (isOverlay && target.tagName !== 'VIDEO') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      target.remove();
    }
  };

  for (const ev of ['pointerdown', 'mousedown', 'click', 'auxclick']) {
    document.addEventListener(ev, killEvent, { capture: true, passive: false });
  }

  document.addEventListener(
    'submit',
    (e) => {
      const form = e.target;
      if (form instanceof HTMLFormElement && form.action && isExternal(form.action)) {
        if (form.target === '_blank' || !e.isTrusted) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      }
    },
    true
  );

  const sweep = (root = document) => {
    root.querySelectorAll?.('meta[http-equiv="refresh" i]').forEach((m) => m.remove());
    root.querySelectorAll?.('div,section,a,span,ins').forEach((el) => {
      if (!(el instanceof HTMLElement)) return;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (
        (s.position === 'fixed' || s.position === 'absolute') &&
        parseFloat(s.zIndex || 0) > 999 &&
        r.width >= innerWidth * 0.9 &&
        r.height >= innerHeight * 0.9 &&
        parseFloat(s.opacity) <= 0.15
      ) {
        el.remove();
      }
    });
  };

  sweep();

  const mo = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node instanceof HTMLMetaElement && node.httpEquiv?.toLowerCase() === 'refresh') {
          node.remove();
        } else if (node instanceof HTMLElement) {
          const st = node.style;
          if (
            (st.position === 'fixed' || st.position === 'absolute') &&
            parseFloat(st.zIndex || 0) > 999 &&
            parseFloat(st.opacity || '1') <= 0.15
          ) {
            node.remove();
          }
        }
      }
    }
  });

  mo.observe(document.documentElement || document, { childList: true, subtree: true });

  window.addEventListener(
    'beforeunload',
    (e) => {
      if (document.activeElement?.closest('a[href]') && isExternal(document.activeElement.closest('a[href]').href)) {
        e.stopImmediatePropagation();
      }
    },
    true
  );
})();
