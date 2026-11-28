import type { Disposable, MotionEnvironment, ScrollSnapshot, SeasonAtmosphere } from '../types/motion';

export interface ParallaxDepthPlanesOptions {
  host: HTMLElement;
  environment: MotionEnvironment;
  initialSeason: SeasonAtmosphere;
}

interface DepthLayer {
  el: HTMLElement;
  speed: number;
  maxShiftPx: number;
}

/**
 * Structures decorative botanical & Sreemangal architectural backdrop elements
 * across three distinct depth planes (far, mid, near) shifted purely via
 * GPU-composited translate3d transforms on native scroll.
 */
export class ParallaxDepthPlanes implements Disposable {
  private readonly wrapper: HTMLElement;
  private readonly layers: DepthLayer[] = [];
  private env: MotionEnvironment;
  private disposed = false;

  constructor(options: ParallaxDepthPlanesOptions) {
    this.env = options.environment;

    const host = options.host;
    if (getComputedStyle(host).position === 'static') {
      host.style.position = 'relative';
    }
    host.style.overflowX = 'clip';

    const wrapper = document.createElement('div');
    wrapper.id = 'shororituParallaxRoot';
    wrapper.className = 'shororitu-parallax-root';
    wrapper.setAttribute('aria-hidden', 'true');
    this.wrapper = wrapper;

    // 1. FAR PLANE — Distant Sreemangal tea-hill contour ridges (slowest drift)
    const farLayer = document.createElement('div');
    farLayer.className = 'shororitu-parallax-plane shororitu-plane-far';
    farLayer.innerHTML = `
      <svg viewBox="0 0 1440 900" preserveAspectRatio="none" class="w-full h-[540px] opacity-35">
        <path d="M0,260 C240,180 460,310 740,220 C1020,130 1240,250 1440,190 L1440,540 L0,540 Z" fill="url(#srFarHillGrad)" />
        <path d="M0,340 C310,275 560,390 880,310 C1140,245 1310,320 1440,295 L1440,540 L0,540 Z" fill="url(#srFarHillGrad2)" />
        <defs>
          <linearGradient id="srFarHillGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#135167" stop-opacity="0.16" />
            <stop offset="100%" stop-color="#0F7A35" stop-opacity="0.03" />
          </linearGradient>
          <linearGradient id="srFarHillGrad2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#82C241" stop-opacity="0.12" />
            <stop offset="100%" stop-color="#135167" stop-opacity="0" />
          </linearGradient>
        </defs>
      </svg>
    `;

    // 2. MID PLANE — Architectural pavilion geometric arcs & seasonal astrolabe rings
    const midLayer = document.createElement('div');
    midLayer.className = 'shororitu-parallax-plane shororitu-plane-mid';
    midLayer.innerHTML = `
      <div class="shororitu-mid-ring shororitu-mid-ring-left"></div>
      <div class="shororitu-mid-ring shororitu-mid-ring-right"></div>
    `;

    // 3. NEAR PLANE — Subtle foreground luminous botanical accents (fastest gentle drift)
    const nearLayer = document.createElement('div');
    nearLayer.className = 'shororitu-parallax-plane shororitu-plane-near';
    nearLayer.innerHTML = `
      <div class="shororitu-near-orb shororitu-near-orb-1"></div>
      <div class="shororitu-near-orb shororitu-near-orb-2"></div>
      <div class="shororitu-near-orb shororitu-near-orb-3"></div>
    `;

    wrapper.append(farLayer, midLayer, nearLayer);
    host.insertBefore(wrapper, host.firstChild);

    this.layers.push(
      { el: farLayer, speed: 0.055, maxShiftPx: 90 },
      { el: midLayer, speed: 0.12, maxShiftPx: 175 },
      { el: nearLayer, speed: 0.2, maxShiftPx: 260 }
    );

    this.setSeason(options.initialSeason);
  }

  public setSeason(season: SeasonAtmosphere): void {
    this.wrapper.style.setProperty('--sr-season-accent', season.swatchHex);
    this.wrapper.style.setProperty('--sr-season-rim', season.rimColor);
  }

  public setEnvironment(env: MotionEnvironment): void {
    this.env = env;
    if (env.prefersReducedMotion) {
      this.resetTransforms();
    }
  }

  public update(scroll: ScrollSnapshot): void {
    if (this.disposed) return;
    if (this.env.prefersReducedMotion) {
      this.resetTransforms();
      return;
    }

    const baseOffset = Math.max(scroll.scrollY - window.innerHeight * 0.45, 0);
    for (let i = 0; i < this.layers.length; i += 1) {
      const layer = this.layers[i];
      const rawShift = baseOffset * layer.speed;
      const clampedShift = Math.min(rawShift, layer.maxShiftPx);
      // Slight alternate direction on mid plane for nuanced depth separation
      const signedShift = i === 1 ? -clampedShift * 0.65 : clampedShift;
      layer.el.style.transform = `translate3d(0, ${signedShift.toFixed(2)}px, 0)`;
    }
  }

  private resetTransforms(): void {
    for (let i = 0; i < this.layers.length; i += 1) {
      this.layers[i].el.style.transform = 'translate3d(0, 0, 0)';
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.wrapper.remove();
    this.layers.length = 0;
  }
}
