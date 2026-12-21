import { useLayoutEffect } from 'react';

// Measure the live button, including its sheet's entrance and any keyboard,
// font or orientation changes. No stored screen coordinates or simulated taps.
export function useGuideAnchor(panel, ring, { selector, scope, active, compact }) {
  useLayoutEffect(() => {
    if (!active || !panel.current) return undefined;
    const coach = panel.current;
    const mark = ring.current;
    const viewport = window.visualViewport;
    let frame = 0, element, described, rafUntil = 0;
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    const restore = () => {
      if (!element) return;
      resize?.unobserve(element);
      const ids = (element.getAttribute('aria-describedby') || '').split(' ').filter(id => id && id !== 'live-guide-tip');
      if (ids.length) element.setAttribute('aria-describedby', ids.join(' '));
      else element.removeAttribute('aria-describedby');
      element.removeAttribute('data-guide-active');
      element = null;
    };
    function schedule() { if (!frame) frame = window.requestAnimationFrame(layout); }
    function layout() {
      frame = 0;
      const screen = scope || coach.closest('.movo-app') || document;
      const found = selector && screen.querySelector(selector);
      const first = found !== element;
      if (first) {
        restore();
        if (found) {
          element = found;
          described = element.getAttribute('aria-describedby');
          if (!compact) element.setAttribute('aria-describedby', [described, 'live-guide-tip'].filter(Boolean).join(' '));
          element.setAttribute('data-guide-active', '');
          resize?.observe(element);
          rafUntil = performance.now() + 450;
        }
      }
      const safe = getComputedStyle(coach);
      const left = (viewport?.offsetLeft || 0) + (parseFloat(safe.getPropertyValue('--tour-left')) || 0);
      const top = (viewport?.offsetTop || 0) + (parseFloat(safe.getPropertyValue('--tour-top')) || 0) + 10;
      const right = (viewport?.offsetLeft || 0) + (viewport?.width || window.innerWidth) - (parseFloat(safe.getPropertyValue('--tour-right')) || 0);
      const bottom = (viewport?.offsetTop || 0) + (viewport?.height || window.innerHeight) - (parseFloat(safe.getPropertyValue('--tour-bottom')) || 0) - 10;
      const nav = !scope && document.querySelector('.bottom-nav');
      const low = nav ? Math.min(bottom, nav.getBoundingClientRect().top - 10) : bottom;
      let rect = found?.getBoundingClientRect();
      const showChoices = found?.classList.contains('acct-institution-search');
      if (rect && first && !found.closest('nav') && (rect.top < top + 54 || rect.bottom > low - (showChoices ? 205 : 28))) {
        found.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: 'instant' });
        rect = found.getBoundingClientRect();
      }
      const w = coach.offsetWidth, h = coach.offsetHeight;
      const cx = rect ? rect.left + rect.width / 2 : (right + left) / 2;
      let x = Math.max(left + 10, Math.min(cx - w / 2, right - 10 - w));
      let y = Math.max(top, low - h);
      const visible = rect && rect.width && rect.height && rect.top < bottom && rect.bottom > top;
      if (visible) {
        const spaceAbove = rect.top - top, spaceBelow = low - rect.bottom;
        const placeAbove = spaceAbove >= h + 16 && (showChoices || spaceBelow < h + 16 || rect.top > (top + low) / 2);
        if (rect.right + w + 28 <= right && (found.closest('nav') || spaceAbove < h + 16 && spaceBelow < h + 16)) {
          x = rect.right + 18;
          y = Math.max(top, Math.min(low - h, rect.top + (rect.height - h) / 2));
        } else if (rect.left - w - 28 >= left && (found.closest('nav') || spaceAbove < h + 16 && spaceBelow < h + 16)) {
          x = rect.left - w - 18;
          y = Math.max(top, Math.min(low - h, rect.top + (rect.height - h) / 2));
        } else if (placeAbove || spaceAbove > spaceBelow && spaceBelow < h + 16) {
          y = Math.max(top, rect.top - h - 16);
        } else {
          y = Math.min(low - h, rect.bottom + 16);
        }
        Object.assign(mark.style, {
          width: rect.width + 8 + 'px', height: rect.height + 8 + 'px',
          borderRadius: Math.min((rect.height + 8) / 2, 6 + (parseFloat(getComputedStyle(found).borderTopLeftRadius) || 8)) + 'px',
          transform: 'translate3d(' + (rect.left - 4) + 'px,' + (rect.top - 4) + 'px,0)',
        });
      }
      mark.hidden = !visible;
      coach.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(Math.max(top, y)) + 'px,0)';
      if (performance.now() < rafUntil) schedule();
    }
    layout();
    resize?.observe(coach);
    // A lazy screen, form error or conditional field can replace the anchor.
    const observer = new MutationObserver(schedule);
    observer.observe(scope || document.querySelector('main') || document.body, { childList: true, subtree: true });
    document.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    return () => {
      observer.disconnect();
      resize?.disconnect();
      window.cancelAnimationFrame(frame);
      document.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      restore();
    };
  }, [active, selector, scope, compact, panel, ring]);
}
