import type { Disposable, MotionEnvironment } from '../types/motion';

export interface MotionEnvironmentController extends Disposable {
  getSnapshot: () => MotionEnvironment;
  subscribe: (listener: (env: MotionEnvironment) => void) => () => void;
}

/**
 * Probes WebGL availability and detects software WebGL renderers
 * (SwiftShader, llvmpipe, softpipe, WARP) via the GPU renderer string.
 * Frees the temporary probe context immediately.
 */
function probeWebGLCapabilities(): { webglSupported: boolean; isSoftwareGl: boolean } {
  if (typeof document === 'undefined') {
    return { webglSupported: false, isSoftwareGl: true };
  }

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) as WebGLRenderingContext | null);

    if (!gl) {
      return { webglSupported: false, isSoftwareGl: true };
    }

    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const param = debugExt ? debugExt.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererString = String(gl.getParameter(param) || '');
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererString);

    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { webglSupported: true, isSoftwareGl };
  } catch {
    return { webglSupported: false, isSoftwareGl: true };
  }
}

/**
 * Reactive environment guard tracking prefers-reduced-motion,
 * touch-only pointer capability, and WebGL / software-GL support.
 */
export function createMotionEnvironment(): MotionEnvironmentController {
  const reducedMotionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  const coarsePointerQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(hover: none) and (pointer: coarse)')
      : null;

  const webglProbe = probeWebGLCapabilities();

  let current: MotionEnvironment = {
    prefersReducedMotion: reducedMotionQuery ? reducedMotionQuery.matches : false,
    isTouchOnly: coarsePointerQuery ? coarsePointerQuery.matches : false,
    webglSupported: webglProbe.webglSupported,
    isSoftwareGl: webglProbe.isSoftwareGl,
  };

  const listeners = new Set<(env: MotionEnvironment) => void>();

  const notify = (): void => {
    const next: MotionEnvironment = {
      ...current,
      prefersReducedMotion: reducedMotionQuery ? reducedMotionQuery.matches : false,
      isTouchOnly: coarsePointerQuery ? coarsePointerQuery.matches : false,
    };

    if (
      next.prefersReducedMotion === current.prefersReducedMotion &&
      next.isTouchOnly === current.isTouchOnly
    ) {
      return;
    }

    current = next;
    listeners.forEach((fn) => fn(current));
  };

  const onReducedMotionChange = (): void => notify();
  const onCoarsePointerChange = (): void => notify();

  if (reducedMotionQuery) {
    if (typeof reducedMotionQuery.addEventListener === 'function') {
      reducedMotionQuery.addEventListener('change', onReducedMotionChange);
    } else if (typeof reducedMotionQuery.addListener === 'function') {
      reducedMotionQuery.addListener(onReducedMotionChange);
    }
  }

  if (coarsePointerQuery) {
    if (typeof coarsePointerQuery.addEventListener === 'function') {
      coarsePointerQuery.addEventListener('change', onCoarsePointerChange);
    } else if (typeof coarsePointerQuery.addListener === 'function') {
      coarsePointerQuery.addListener(onCoarsePointerChange);
    }
  }

  return {
    getSnapshot: () => current,
    subscribe: (listener: (env: MotionEnvironment) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose: () => {
      listeners.clear();
      if (reducedMotionQuery) {
        if (typeof reducedMotionQuery.removeEventListener === 'function') {
          reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
        } else if (typeof reducedMotionQuery.removeListener === 'function') {
          reducedMotionQuery.removeListener(onReducedMotionChange);
        }
      }
      if (coarsePointerQuery) {
        if (typeof coarsePointerQuery.removeEventListener === 'function') {
          coarsePointerQuery.removeEventListener('change', onCoarsePointerChange);
        } else if (typeof coarsePointerQuery.removeListener === 'function') {
          coarsePointerQuery.removeListener(onCoarsePointerChange);
        }
      }
    },
  };
}
