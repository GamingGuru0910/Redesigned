import type { Disposable, MotionEnvironment } from '../types/motion';

export interface TiltCardOptions {
  /** Maximum rotation angle in degrees (strictly capped <= 7deg) */
  maxTiltDeg?: number;
  /** Subtle hover lift scale */
  hoverScale?: number;
  /** CSS selectors targeting feature/content cards */
  selectors: string[];
  /** Containers whose dynamic children (e.g., filtered cottages) should auto-bind */
  dynamicContainers?: string[];
  environment: MotionEnvironment;
}

interface BoundCard {
  el: HTMLElement;
  sheenEl: HTMLElement;
  createdSheen: boolean;
  onPointerMove: (e: PointerEvent) => void;
  onPointerEnter: (e: PointerEvent) => void;
  onPointerLeave: () => void;
}

/**
 * Modular CSS 3D perspective tilt controller with smooth cursor-following
 * specular sheen. Automatically disables hover-tilt jitter on touch-only
 * devices and under prefers-reduced-motion, and observes dynamic card grids.
 */
export class TiltCardController implements Disposable {
  private readonly maxTiltDeg: number;
  private readonly hoverScale: number;
  private readonly selectors: string[];
  private env: MotionEnvironment;

  private readonly boundCards = new Map<HTMLElement, BoundCard>();
  private readonly observers: MutationObserver[] = [];
  private disposed = false;

  constructor(options: TiltCardOptions) {
    // Strictly clamp within +/- 7 degrees per spec (subtle luxury default: 6.2deg)
    this.maxTiltDeg = Math.min(Math.max(options.maxTiltDeg ?? 6.2, 2), 6.8);
    this.hoverScale = options.hoverScale ?? 1.014;
    this.selectors = options.selectors;
    this.env = options.environment;

    this.scanAndBind();

    if (options.dynamicContainers) {
      for (const selector of options.dynamicContainers) {
        const container = document.querySelector<HTMLElement>(selector);
        if (!container || typeof MutationObserver === 'undefined') continue;
        const observer = new MutationObserver(() => {
          this.pruneDetached();
          this.scanAndBind();
        });
        observer.observe(container, { childList: true, subtree: false });
        this.observers.push(observer);
      }
    }
  }

  public setEnvironment(env: MotionEnvironment): void {
    this.env = env;
    if (this.isDisabled()) {
      this.boundCards.forEach((card) => this.resetCard(card));
    }
  }

  private isDisabled(): boolean {
    return this.env.prefersReducedMotion || this.env.isTouchOnly;
  }

  private scanAndBind(): void {
    if (this.disposed) return;

    const matched = new Set<HTMLElement>();
    for (const selector of this.selectors) {
      document.querySelectorAll<HTMLElement>(selector).forEach((el) => matched.add(el));
    }

    matched.forEach((el) => {
      if (this.boundCards.has(el)) return;
      this.bindCard(el);
    });
  }

  private bindCard(el: HTMLElement): void {
    el.classList.add('sr-tilt-card');
    if (getComputedStyle(el).position === 'static') {
      el.style.position = 'relative';
    }

    // Reuse existing #heroTiltSheen if present, otherwise inject a dedicated sheen overlay
    let sheenEl = el.querySelector<HTMLElement>('.sr-tilt-sheen, #heroTiltSheen');
    let createdSheen = false;
    if (!sheenEl) {
      sheenEl = document.createElement('div');
      sheenEl.className = 'sr-tilt-sheen';
      sheenEl.setAttribute('aria-hidden', 'true');
      el.appendChild(sheenEl);
      createdSheen = true;
    } else {
      sheenEl.classList.add('sr-tilt-sheen');
    }

    let rafId = 0;
    let targetRx = 0;
    let targetRy = 0;
    let mxPct = 50;
    let myPct = 35;

    const applyTransform = (): void => {
      rafId = 0;
      if (this.disposed || this.isDisabled()) return;
      el.style.transform = `perspective(1050px) rotateX(${targetRx.toFixed(2)}deg) rotateY(${targetRy.toFixed(2)}deg) scale3d(${this.hoverScale}, ${this.hoverScale}, 1)`;
      sheenEl!.style.setProperty('--mx', `${mxPct.toFixed(1)}%`);
      sheenEl!.style.setProperty('--my', `${myPct.toFixed(1)}%`);
      sheenEl!.style.opacity = '1';
    };

    const onPointerEnter = (event: PointerEvent): void => {
      if (this.isDisabled() || event.pointerType === 'touch') return;
      el.classList.add('sr-tilt-active');
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (this.isDisabled() || event.pointerType === 'touch') return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
      const ny = Math.min(Math.max((event.clientY - rect.top) / rect.height, 0), 1);

      // Map 0..1 to -maxTiltDeg..+maxTiltDeg smoothly
      targetRy = (nx - 0.5) * 2 * this.maxTiltDeg;
      targetRx = (0.5 - ny) * 2 * this.maxTiltDeg;
      mxPct = nx * 100;
      myPct = ny * 100;

      if (rafId === 0) {
        rafId = window.requestAnimationFrame(applyTransform);
      }
    };

    const onPointerLeave = (): void => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      this.resetCard(record);
    };

    const record: BoundCard = {
      el,
      sheenEl,
      createdSheen,
      onPointerMove,
      onPointerEnter,
      onPointerLeave,
    };

    el.addEventListener('pointerenter', onPointerEnter, { passive: true });
    el.addEventListener('pointermove', onPointerMove, { passive: true });
    el.addEventListener('pointerleave', onPointerLeave, { passive: true });

    this.boundCards.set(el, record);
  }

  private resetCard(card: BoundCard): void {
    card.el.classList.remove('sr-tilt-active');
    card.el.style.transform = 'perspective(1050px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)';
    card.sheenEl.style.opacity = '0';
  }

  private pruneDetached(): void {
    this.boundCards.forEach((card, el) => {
      if (!document.contains(el)) {
        el.removeEventListener('pointerenter', card.onPointerEnter);
        el.removeEventListener('pointermove', card.onPointerMove);
        el.removeEventListener('pointerleave', card.onPointerLeave);
        this.boundCards.delete(el);
      }
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.observers.forEach((obs) => obs.disconnect());
    this.observers.length = 0;

    this.boundCards.forEach((card) => {
      card.el.removeEventListener('pointerenter', card.onPointerEnter);
      card.el.removeEventListener('pointermove', card.onPointerMove);
      card.el.removeEventListener('pointerleave', card.onPointerLeave);
      card.el.classList.remove('sr-tilt-card', 'sr-tilt-active');
      card.el.style.transform = '';
      if (card.createdSheen) {
        card.sheenEl.remove();
      }
    });
    this.boundCards.clear();
  }
}
