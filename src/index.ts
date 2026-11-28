import {
  SEASON_ATMOSPHERES,
  SEASON_ORDER,
  type Disposable,
  type SeasonId,
} from './types/motion';
import { createMotionEnvironment } from './hooks/useMotionEnvironment';
import { createPointerTracker } from './hooks/usePointerTracker';
import { createScrollTracker } from './hooks/useScrollProgress';
import { Hero3DCanvas } from './three/Hero3DCanvas';
import { ParallaxDepthPlanes } from './components/ParallaxDepthPlanes';
import { TiltCardController } from './components/TiltCardController';
import { ScrollChoreographer } from './components/ScrollChoreographer';
import { SeasonAtmosphereDock } from './components/SeasonAtmosphereDock';

declare global {
  interface Window {
    __shororituMotionCleanup?: () => void;
    __shororituSetSeason?: (seasonId: SeasonId) => void;
  }
}

/**
 * Picks a sensible default Bengal season based on the current calendar month.
 */
function detectInitialSeason(): SeasonId {
  const month = new Date().getMonth(); // 0=Jan .. 11=Dec
  if (month === 1 || month === 2) return 'basanta';
  if (month === 3 || month === 4) return 'grishma';
  if (month === 5 || month === 6) return 'barsha';
  if (month === 7 || month === 8) return 'sharat';
  if (month === 9 || month === 10) return 'hemanta';
  return 'sheet';
}

function bootShororituMotionEngine(): Disposable {
  const disposables: Disposable[] = [];

  // 1. Reactive Environment Guard (reduced-motion, touch-only, WebGL & software-GL)
  const envController = createMotionEnvironment();
  disposables.push(envController);
  const initialEnv = envController.getSnapshot();

  // 2. Passive Pointer & Scroll Progress Hooks
  const heroSection = document.getElementById('home');
  const mainCanvas = document.querySelector<HTMLElement>('main.sage-mesh-bg');
  const bookingBarWrap = document.getElementById('heroBookingForm')?.closest('.relative.z-10') as HTMLElement | null;

  const pointerTracker = createPointerTracker();
  const scrollTracker = createScrollTracker(heroSection);
  disposables.push(pointerTracker, scrollTracker);

  // 3. Central Motion State (Active Season & Dark/Light Mode)
  let activeSeasonId: SeasonId = detectInitialSeason();
  let isDarkMode = document.documentElement.classList.contains('dark');

  let hero3D: Hero3DCanvas | null = null;
  let parallaxPlanes: ParallaxDepthPlanes | null = null;
  let seasonDock: SeasonAtmosphereDock | null = null;

  const applySeason = (nextSeason: SeasonId): void => {
    if (!SEASON_ATMOSPHERES[nextSeason]) return;
    activeSeasonId = nextSeason;
    const atmosphere = SEASON_ATMOSPHERES[activeSeasonId];
    hero3D?.setSeason(atmosphere);
    parallaxPlanes?.setSeason(atmosphere);
    seasonDock?.setActiveSeason(activeSeasonId);
  };

  const cycleSeason = (): void => {
    const idx = SEASON_ORDER.indexOf(activeSeasonId);
    const nextId = SEASON_ORDER[(idx + 1) % SEASON_ORDER.length];
    applySeason(nextId);
  };

  // 4. Interactive 3D Hero & Ambient Scene (Three.js)
  if (heroSection) {
    let canvasHost = document.getElementById('shororituHero3DHost');
    if (!canvasHost) {
      canvasHost = document.createElement('div');
      canvasHost.id = 'shororituHero3DHost';
      canvasHost.className = 'shororitu-hero-3d-host';
      canvasHost.setAttribute('aria-hidden', 'true');
      // Place cleanly behind foreground hero text/controls (z-[2]) and above hero cover image (z-0)
      heroSection.insertBefore(canvasHost, heroSection.children[1] || null);
    }

    hero3D = new Hero3DCanvas({
      container: canvasHost,
      environment: initialEnv,
      initialSeason: SEASON_ATMOSPHERES[activeSeasonId],
      initialDarkMode: isDarkMode,
      getPointer: pointerTracker.getState,
      getScroll: scrollTracker.getSnapshot,
      onFocalClick: cycleSeason,
    });
    disposables.push(hero3D);
  }

  // 5. Compact Collapsible Six-Season Atmosphere Dock inside Hero
  if (bookingBarWrap) {
    seasonDock = new SeasonAtmosphereDock({
      mountBefore: bookingBarWrap,
      initialSeason: activeSeasonId,
      onSelectSeason: applySeason,
    });
    disposables.push(seasonDock);
  }

  // 6. Three-Plane GPU-Composited Parallax Depth Backdrop
  if (mainCanvas) {
    parallaxPlanes = new ParallaxDepthPlanes({
      host: mainCanvas,
      environment: initialEnv,
      initialSeason: SEASON_ATMOSPHERES[activeSeasonId],
    });
    disposables.push(parallaxPlanes);
  }

  // 7. Smooth 3D Perspective Tilt Cards (+/- 6.2 deg + specular sheen)
  const tiltController = new TiltCardController({
    maxTiltDeg: 6.2,
    hoverScale: 1.014,
    environment: initialEnv,
    selectors: [
      '#heroTiltCard',
      '#cottageGrid > article',
      '#experiences article',
      '#experiences .glass-light',
      '#reviews article',
      '#reviews .glass-light',
      'main section .gallery-trigger',
    ],
    dynamicContainers: ['#cottageGrid'],
  });
  disposables.push(tiltController);

  // 8. Scroll-Choreographed Storytelling Reveals
  const scrollChoreographer = new ScrollChoreographer({
    environment: initialEnv,
  });
  disposables.push(scrollChoreographer);

  // 9. Subscribe Scroll Consumers
  const unsubScroll = scrollTracker.subscribe((snapshot) => {
    parallaxPlanes?.update(snapshot);
    scrollChoreographer.update(snapshot);
  });
  disposables.push({ dispose: unsubScroll });

  // 10. Subscribe Reactive Environment Changes (Reduced Motion / Touch)
  const unsubEnv = envController.subscribe((nextEnv) => {
    hero3D?.setEnvironment(nextEnv);
    parallaxPlanes?.setEnvironment(nextEnv);
    tiltController.setEnvironment(nextEnv);
    scrollChoreographer.setEnvironment(nextEnv);
  });
  disposables.push({ dispose: unsubEnv });

  // 11. Observe Existing Light/Dark Mode Toggle on <html>
  const themeObserver = new MutationObserver(() => {
    const nextDark = document.documentElement.classList.contains('dark');
    if (nextDark !== isDarkMode) {
      isDarkMode = nextDark;
      hero3D?.setDarkMode(isDarkMode);
    }
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
  disposables.push({ dispose: () => themeObserver.disconnect() });

  // Refresh scroll metrics once full page assets & cottage grids settle
  const refreshTimer = window.setTimeout(() => scrollTracker.refreshMetrics(), 350);
  disposables.push({ dispose: () => window.clearTimeout(refreshTimer) });

  window.__shororituSetSeason = applySeason;

  const cleanup = (): void => {
    for (let i = disposables.length - 1; i >= 0; i -= 1) {
      disposables[i].dispose();
    }
    disposables.length = 0;
  };

  window.__shororituMotionCleanup = cleanup;
  window.addEventListener('beforeunload', cleanup, { once: true });

  return { dispose: cleanup };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    bootShororituMotionEngine();
  }, { once: true });
} else {
  bootShororituMotionEngine();
}
