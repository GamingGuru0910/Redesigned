import type { Disposable, ScrollSnapshot } from '../types/motion';

export interface ScrollTrackerController extends Disposable {
  getSnapshot: () => ScrollSnapshot;
  subscribe: (listener: (snapshot: ScrollSnapshot) => void) => () => void;
  refreshMetrics: () => void;
}

/**
 * Passive, non-hijacking scroll progress tracker coalescing updates to one
 * animation frame so parallax planes, 3D camera depth, and scroll reveals
 * share a single measurement source with zero layout thrashing.
 */
export function createScrollTracker(heroElement: HTMLElement | null): ScrollTrackerController {
  let maxScroll = 1;
  let heroHeight = 760;
  let lastScrollY = window.scrollY || 0;
  let rafId = 0;

  const snapshot: ScrollSnapshot = {
    scrollY: lastScrollY,
    pageProgress: 0,
    heroProgress: 0,
    velocity: 0,
  };

  const listeners = new Set<(s: ScrollSnapshot) => void>();

  const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

  const measure = (): void => {
    const docHeight = Math.max(
      document.documentElement.scrollHeight,
      document.body ? document.body.scrollHeight : 0
    );
    maxScroll = Math.max(docHeight - window.innerHeight, 1);
    heroHeight = Math.max(
      heroElement ? heroElement.offsetHeight : window.innerHeight,
      360
    );
  };

  const computeAndEmit = (): void => {
    rafId = 0;
    const currentY = window.scrollY || window.pageYOffset || 0;
    const delta = currentY - lastScrollY;
    lastScrollY = currentY;

    snapshot.scrollY = currentY;
    snapshot.pageProgress = clamp01(currentY / maxScroll);
    snapshot.heroProgress = clamp01(currentY / heroHeight);
    snapshot.velocity = snapshot.velocity * 0.72 + delta * 0.28;

    listeners.forEach((fn) => fn(snapshot));
  };

  const scheduleUpdate = (): void => {
    if (rafId !== 0) return;
    rafId = window.requestAnimationFrame(computeAndEmit);
  };

  const handleResize = (): void => {
    measure();
    scheduleUpdate();
  };

  measure();
  computeAndEmit();

  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', handleResize, { passive: true });

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: (s: ScrollSnapshot) => void) => {
      listeners.add(listener);
      listener(snapshot);
      return () => {
        listeners.delete(listener);
      };
    },
    refreshMetrics: () => {
      measure();
      scheduleUpdate();
    },
    dispose: () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', handleResize);
      listeners.clear();
    },
  };
}
