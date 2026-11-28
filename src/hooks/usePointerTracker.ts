import type { Disposable, PointerState } from '../types/motion';

export interface PointerTrackerController extends Disposable {
  getState: () => PointerState;
}

/**
 * Passive window-level pointer tracker producing normalized coordinates (-1..1)
 * without interfering with native clicks, buttons, inputs, or links.
 */
export function createPointerTracker(): PointerTrackerController {
  const state: PointerState = {
    ndcX: 0,
    ndcY: 0,
    clientX: 0,
    clientY: 0,
    active: false,
  };

  const handlePointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    state.clientX = event.clientX;
    state.clientY = event.clientY;
    state.ndcX = (event.clientX / width) * 2 - 1;
    state.ndcY = -(event.clientY / height) * 2 + 1;
    state.active = true;
  };

  const handlePointerLeave = (): void => {
    state.ndcX = 0;
    state.ndcY = 0;
    state.active = false;
  };

  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  document.addEventListener('mouseleave', handlePointerLeave, { passive: true });

  return {
    getState: () => state,
    dispose: () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
    },
  };
}
