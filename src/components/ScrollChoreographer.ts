import type { Disposable, MotionEnvironment, ScrollSnapshot } from '../types/motion';

export interface ScrollChoreographerOptions {
  environment: MotionEnvironment;
}

interface DepthNode {
  el: HTMLElement;
  rangePx: number;
}

/**
 * Scroll-choreographed storytelling controller driving staggered section/card
 * reveals (opacity, scale, depth offset) and gentle scroll-linked depth shifts
 * without hijacking or locking native browser scroll.
 */
export class ScrollChoreographer implements Disposable {
  private env: MotionEnvironment;
  private observer: IntersectionObserver | null = null;
  private readonly revealTargets: HTMLElement[] = [];
  private readonly depthNodes: DepthNode[] = [];
  private disposed = false;

  constructor(options: ScrollChoreographerOptions) {
    this.env = options.environment;
    this.collectTargets();
    this.setupRevealObserver();
  }

  public setEnvironment(env: MotionEnvironment): void {
    this.env = env;
    if (env.prefersReducedMotion) {
      this.revealAllImmediately();
      this.depthNodes.forEach(({ el }) => {
        el.style.setProperty('--sr-scroll-depth', '0px');
      });
    }
  }

  public update(scroll: ScrollSnapshot): void {
    if (this.disposed || this.env.prefersReducedMotion) return;

    const vh = Math.max(window.innerHeight, 320);
    // Subtle scroll-linked depth progress on section headers & showcase containers
    for (let i = 0; i < this.depthNodes.length; i += 1) {
      const node = this.depthNodes[i];
      const rect = node.el.getBoundingClientRect();
      // Skip off-screen nodes to keep frame cost minimal
      if (rect.bottom < -120 || rect.top > vh + 120) continue;

      const centerProgress = (rect.top + rect.height * 0.5) / vh - 0.5;
      const clamped = Math.max(-1, Math.min(1, centerProgress));
      const offsetPx = clamped * node.rangePx;
      node.el.style.setProperty('--sr-scroll-depth', `${offsetPx.toFixed(1)}px`);
    }

    // Expose normalized page scroll progress on root for subtle ambient CSS sync
    document.documentElement.style.setProperty(
      '--sr-page-progress',
      scroll.pageProgress.toFixed(4)
    );
  }

  private collectTargets(): void {
    const sections = document.querySelectorAll<HTMLElement>('main section');

    sections.forEach((section) => {
      // Section headings and intro copy reveal smoothly first
      const headingBlocks = section.querySelectorAll<HTMLElement>('h2, h2 + p');
      headingBlocks.forEach((el, idx) => {
        this.registerReveal(el, idx * 70, 'heading');
      });

      // Cards & glass panels stagger gracefully in sequence
      const cards = section.querySelectorAll<HTMLElement>(
        'article, .glass-light, .glass-over-image-deep'
      );
      let staggerIndex = 0;
      cards.forEach((card) => {
        // Avoid double-registering nested panels inside already registered cards
        if (card.closest('.sr-reveal') && card.closest('.sr-reveal') !== card) return;
        this.registerReveal(card, (staggerIndex % 4) * 75, 'card');
        staggerIndex += 1;
      });

      // Register section header wrapper for subtle scroll-linked vertical depth drift
      const firstChild = section.firstElementChild as HTMLElement | null;
      if (firstChild) {
        firstChild.classList.add('sr-scroll-depth-node');
        this.depthNodes.push({ el: firstChild, rangePx: 14 });
      }
    });
  }

  private registerReveal(el: HTMLElement, delayMs: number, variant: 'heading' | 'card'): void {
    if (el.classList.contains('sr-reveal')) return;
    el.classList.add('sr-reveal', variant === 'heading' ? 'sr-reveal-heading' : 'sr-reveal-card');
    el.style.setProperty('--sr-reveal-delay', `${delayMs}ms`);
    this.revealTargets.push(el);
  }

  private setupRevealObserver(): void {
    if (this.env.prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      this.revealAllImmediately();
      return;
    }

    this.observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('sr-revealed');
            this.observer?.unobserve(entry.target);
          }
        });
      },
      {
        rootMargin: '0px 0px -8% 0px',
        threshold: 0.08,
      }
    );

    const vh = window.innerHeight || 900;
    this.revealTargets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      // Immediately reveal anything already above or near the initial viewport fold
      if (rect.top < vh * 0.92) {
        el.classList.add('sr-revealed');
      } else {
        this.observer?.observe(el);
      }
    });
  }

  private revealAllImmediately(): void {
    this.revealTargets.forEach((el) => {
      el.classList.add('sr-revealed');
    });
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    this.revealTargets.forEach((el) => {
      el.classList.remove('sr-reveal', 'sr-reveal-heading', 'sr-reveal-card', 'sr-revealed');
      el.style.removeProperty('--sr-reveal-delay');
    });
    this.depthNodes.forEach(({ el }) => {
      el.classList.remove('sr-scroll-depth-node');
      el.style.removeProperty('--sr-scroll-depth');
    });
    this.revealTargets.length = 0;
    this.depthNodes.length = 0;
  }
}
