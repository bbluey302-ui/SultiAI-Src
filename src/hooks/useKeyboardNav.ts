import { useEffect } from 'react';

const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number']);

const isEditable = (el: EventTarget | null): el is HTMLElement =>
  el instanceof HTMLElement &&
  (el.tagName === 'TEXTAREA' ||
    (el.tagName === 'INPUT' && TEXT_INPUT_TYPES.has((el as HTMLInputElement).type)) ||
    el.isContentEditable);

/**
 * Tracks whether the virtual keyboard is likely open and toggles a
 * `keyboard-open` class on <html>. While active, CSS hides the bottom nav
 * (`[data-app-nav]`) and collapses `--nav-height` so shells reclaim the space.
 *
 * Detection: an editable element is focused AND the layout viewport has
 * shrunk well below its largest observed height. With
 * `interactive-widget=resizes-content` the viewport shrinks when the keyboard
 * opens, so no visualViewport delta is needed; the height floor keeps desktop
 * windows (no shrink) from ever matching.
 */
export function useKeyboardNav() {
  useEffect(() => {
    let editableFocused = false;
    let maxViewportHeight = window.innerHeight;
    let raf = 0;

    const evaluate = () => {
      raf = 0;
      maxViewportHeight = Math.max(maxViewportHeight, window.innerHeight);
      const vv = window.visualViewport;
      // Chromium (resizes-content): layout viewport itself shrinks.
      // iOS Safari: layout viewport stays put, visualViewport shrinks instead.
      const layoutShrunk = window.innerHeight < maxViewportHeight * 0.72;
      const visualShrunk = !!vv && vv.height < window.innerHeight * 0.72;
      const keyboardOpen = editableFocused && (layoutShrunk || visualShrunk);
      document.documentElement.classList.toggle('keyboard-open', keyboardOpen);

      // On iOS the layout viewport does NOT shrink for the keyboard, so
      // expose the visual overlap as --keyboard-height for shells that pin
      // a composer to the bottom. ~0 on Chromium where innerHeight already
      // excludes the keyboard.
      const keyboardPx =
        keyboardOpen && vv
          ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
          : 0;
      document.documentElement.style.setProperty('--keyboard-height', `${keyboardPx}px`);
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(evaluate);
    };

    const onFocusIn = (event: FocusEvent) => {
      if (isEditable(event.target)) {
        editableFocused = true;
        schedule();
      }
    };

    const onFocusOut = () => {
      // Defer so a focus hand-off between two inputs doesn't flicker; also
      // covers taps on non-focusable controls (mobile buttons keep focus on
      // the textarea, which is what we want — keyboard stays open).
      setTimeout(() => {
        editableFocused = isEditable(document.activeElement);
        schedule();
      }, 60);
    };

    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    evaluate();

    return () => {
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      window.visualViewport?.removeEventListener('resize', schedule);
      if (raf) cancelAnimationFrame(raf);
      document.documentElement.classList.remove('keyboard-open');
      document.documentElement.style.removeProperty('--keyboard-height');
    };
  }, []);
}
