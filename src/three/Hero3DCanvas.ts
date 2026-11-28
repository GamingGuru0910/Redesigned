import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  Disposable,
  MotionEnvironment,
  PointerState,
  ScrollSnapshot,
  SeasonAtmosphere,
} from '../types/motion';
import { createFocalSculpture, type FocalSculptureHandle } from './createFocalSculpture';
import { createAtmosphereField, type AtmosphereFieldHandle } from './createAtmosphereField';

export interface Hero3DCanvasOptions {
  container: HTMLElement;
  environment: MotionEnvironment;
  initialSeason: SeasonAtmosphere;
  initialDarkMode: boolean;
  getPointer: () => PointerState;
  getScroll: () => ScrollSnapshot;
  onFocalClick?: () => void;
}

const _keyTargetColor = new THREE.Color();
const _fillSkyTargetColor = new THREE.Color();
const _fillGroundTargetColor = new THREE.Color();
const _rimTargetColor = new THREE.Color();
const _fogTargetColor = new THREE.Color();
const _rayPointer = new THREE.Vector2();

/**
 * Renders a polished non-WebGL architectural SVG + CSS atmospheric fallback
 * when WebGL is unavailable or permanently lost.
 */
function renderNonWebGLFallback(container: HTMLElement, season: SeasonAtmosphere): HTMLElement {
  const fallback = document.createElement('div');
  fallback.className = 'shororitu-3d-fallback';
  fallback.setAttribute('aria-hidden', 'true');
  fallback.innerHTML = `
    <svg viewBox="0 0 640 420" fill="none" xmlns="http://www.w3.org/2000/svg" class="w-full h-full opacity-70">
      <defs>
        <radialGradient id="srFallbackAura" cx="50%" cy="46%" r="44%">
          <stop offset="0%" stop-color="${season.rimColor}" stop-opacity="0.34" />
          <stop offset="55%" stop-color="#135167" stop-opacity="0.14" />
          <stop offset="100%" stop-color="#0F7A35" stop-opacity="0" />
        </radialGradient>
      </defs>
      <rect width="640" height="420" fill="url(#srFallbackAura)" />
      <g transform="translate(320 200)" stroke-linecap="round" stroke-linejoin="round">
        <ellipse cx="0" cy="0" rx="156" ry="52" stroke="rgba(217,162,76,0.42)" stroke-width="1.4" transform="rotate(-14)" />
        <ellipse cx="0" cy="0" rx="196" ry="66" stroke="rgba(130,194,65,0.34)" stroke-width="1.2" transform="rotate(12)" />
        <polygon points="0,-78 74,-22 58,-14 0,-56 -58,-14 -74,-22" fill="rgba(19,81,103,0.52)" stroke="rgba(255,255,255,0.38)" stroke-width="1.2" />
        <polygon points="0,-46 38,-14 38,34 -38,34 -38,-14" fill="rgba(15,122,53,0.22)" stroke="rgba(217,162,76,0.45)" stroke-width="1.1" />
        <polygon points="0,-16 14,4 0,24 -14,4" fill="${season.emissiveColor}" fill-opacity="0.65" />
        <ellipse cx="0" cy="48" rx="92" ry="18" fill="rgba(12,36,30,0.45)" stroke="rgba(130,194,65,0.42)" stroke-width="1" />
      </g>
    </svg>
  `;
  container.replaceChildren(fallback);
  return fallback;
}

/**
 * Dedicated, reusable interactive 3D hero & ambient scene component.
 * Handles Three.js WebGL setup, RoomEnvironment PBR IBL, three-point lighting,
 * seasonal damping, throttled raycasting, scroll-linked camera depth, off-screen
 * pausing, software-WebGL pacing, context loss recovery, and complete disposal.
 */
export class Hero3DCanvas implements Disposable {
  private readonly container: HTMLElement;
  private readonly getPointer: () => PointerState;
  private readonly getScroll: () => ScrollSnapshot;
  private readonly onFocalClick?: () => void;

  private env: MotionEnvironment;
  private season: SeasonAtmosphere;
  private isDarkMode: boolean;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private sculpture: FocalSculptureHandle | null = null;
  private atmosphere: AtmosphereFieldHandle | null = null;

  private keyLight: THREE.DirectionalLight | null = null;
  private fillLight: THREE.HemisphereLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private fog: THREE.FogExp2 | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private lastRaycastMs = 0;
  private isHovered = false;
  private clickPulse = 0;

  private isVisible = true;
  private isTabVisible = typeof document !== 'undefined' ? !document.hidden : true;
  private isContextLost = false;
  private disposed = false;

  private frameId = 0;
  private timerId = 0;
  private lastFrameMs = 0;
  private elapsedSeconds = 0;

  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;

  constructor(options: Hero3DCanvasOptions) {
    this.container = options.container;
    this.env = options.environment;
    this.season = options.initialSeason;
    this.isDarkMode = options.initialDarkMode;
    this.getPointer = options.getPointer;
    this.getScroll = options.getScroll;
    this.onFocalClick = options.onFocalClick;

    this.raycaster.layers.set(1);

    if (!this.env.webglSupported) {
      renderNonWebGLFallback(this.container, this.season);
      return;
    }

    const mounted = this.initWebGLScene();
    if (!mounted) {
      renderNonWebGLFallback(this.container, this.season);
      return;
    }

    this.bindLifecycleListeners();
    this.lastFrameMs = performance.now();
    this.scheduleNextFrame();
  }

  public setSeason(season: SeasonAtmosphere): void {
    this.season = season;
    if (!this.renderer) {
      renderNonWebGLFallback(this.container, this.season);
    } else if (this.env.prefersReducedMotion) {
      this.renderSingleFrame(0.016);
    }
  }

  public setDarkMode(isDark: boolean): void {
    this.isDarkMode = isDark;
    if (this.renderer && this.env.prefersReducedMotion) {
      this.renderSingleFrame(0.016);
    }
  }

  public setEnvironment(env: MotionEnvironment): void {
    const wasReduced = this.env.prefersReducedMotion;
    this.env = env;
    if (this.renderer && wasReduced && !env.prefersReducedMotion) {
      this.lastFrameMs = performance.now();
      this.scheduleNextFrame();
    } else if (this.renderer && env.prefersReducedMotion) {
      this.renderSingleFrame(0.016);
    }
  }

  private initWebGLScene(): boolean {
    try {
      const { isSoftwareGl } = this.env;
      const width = Math.max(this.container.clientWidth, 320);
      const height = Math.max(this.container.clientHeight, 320);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.setClearColor(0x000000, 0);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      renderer.domElement.className = 'w-full h-full block';
      renderer.domElement.setAttribute('aria-hidden', 'true');
      this.container.replaceChildren(renderer.domElement);

      const scene = new THREE.Scene();
      const fogColor = this.isDarkMode ? this.season.fogDark : this.season.fogLight;
      const fog = new THREE.FogExp2(fogColor, this.season.fogDensity);
      scene.fog = fog;

      // Studio PBR Environment Map (RoomEnvironment + PMREMGenerator)
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
      pmremGenerator.dispose();

      // Perspective camera positioned for subtle luxury framing
      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 45);
      camera.position.set(0, 0.35, 7.6);
      camera.lookAt(0, 0.05, 0);

      // --- Three-Point Lighting Rig ---
      // 1. Warm/Neutral Directional Key Light
      const keyLight = new THREE.DirectionalLight(this.season.keyColor, this.season.keyIntensity);
      keyLight.position.set(5.2, 6.4, 5.5);
      keyLight.castShadow = !isSoftwareGl;
      if (!isSoftwareGl) {
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 20;
        keyLight.shadow.camera.left = -4;
        keyLight.shadow.camera.right = 4;
        keyLight.shadow.camera.top = 4;
        keyLight.shadow.camera.bottom = -4;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.normalBias = 0.02;
      }
      scene.add(keyLight);

      // 2. Cool Sky / Ground Hemisphere Fill Light
      const fillLight = new THREE.HemisphereLight(
        this.season.fillSkyColor,
        this.season.fillGroundColor,
        this.season.fillIntensity
      );
      scene.add(fillLight);

      // 3. Seasonal Accent Rim Backlight
      const rimLight = new THREE.DirectionalLight(this.season.rimColor, this.season.rimIntensity);
      rimLight.position.set(-5.0, 3.2, -5.2);
      scene.add(rimLight);

      // --- Central Sculptural Focal Assembly & Multi-Depth Particle Field ---
      const sculpture = createFocalSculpture(isSoftwareGl);
      this.positionSculptureForViewport(sculpture.root, width);
      scene.add(sculpture.root);

      const atmosphere = createAtmosphereField(isSoftwareGl);
      scene.add(atmosphere.points);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.envRenderTarget = envRT;
      this.sculpture = sculpture;
      this.atmosphere = atmosphere;
      this.keyLight = keyLight;
      this.fillLight = fillLight;
      this.rimLight = rimLight;
      this.fog = fog;

      // Render first frame immediately so there is zero blank delay
      this.renderSingleFrame(0.016);
      return true;
    } catch {
      return false;
    }
  }

  private positionSculptureForViewport(root: THREE.Group, width: number): void {
    // Keep focal assembly poised in the visual sweet spot between headline and showcase card
    if (width >= 1024) {
      root.position.set(0.35, 0.25, -0.35);
    } else {
      root.position.set(0, 0.45, -0.8);
    }
  }

  private handleResize = (): void => {
    if (!this.renderer || !this.camera || !this.sculpture || this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 320);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(
      this.env.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(width, height, false);
    this.positionSculptureForViewport(this.sculpture.root, width);

    if (this.env.prefersReducedMotion) {
      this.renderSingleFrame(0.016);
    }
  };

  private handleVisibilityChange = (): void => {
    this.isTabVisible = !document.hidden;
    if (this.isTabVisible && this.isVisible && !this.disposed && !this.env.prefersReducedMotion) {
      this.lastFrameMs = performance.now();
      this.scheduleNextFrame();
    }
  };

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.isContextLost = true;
    this.cancelScheduledFrame();
    renderNonWebGLFallback(this.container, this.season);
  };

  private handleContextRestored = (): void => {
    if (this.disposed) return;
    this.isContextLost = false;
    if (this.renderer) {
      this.container.replaceChildren(this.renderer.domElement);
      this.lastFrameMs = performance.now();
      this.scheduleNextFrame();
    }
  };

  private handleWindowClick = (event: MouseEvent): void => {
    if (!this.camera || !this.sculpture || !this.isVisible || this.disposed) return;

    // Never interfere when the user clicks an interactive UI control
    const target = event.target as HTMLElement | null;
    if (target && target.closest('a, button, input, select, textarea, label, [role="button"], [role="tab"], form')) {
      return;
    }

    if (this.hitTestSculpture(event.clientX, event.clientY)) {
      this.clickPulse = 1.0;
      if (this.onFocalClick) {
        this.onFocalClick();
      }
      if (this.env.prefersReducedMotion) {
        this.renderSingleFrame(0.016);
      }
    }
  };

  private hitTestSculpture(clientX: number, clientY: number): boolean {
    if (!this.camera || !this.sculpture || !this.renderer) return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      return false;
    }

    _rayPointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    this.raycaster.setFromCamera(_rayPointer, this.camera);
    const hits = this.raycaster.intersectObject(this.sculpture.hitProxy, false);
    return hits.length > 0;
  }

  private bindLifecycleListeners(): void {
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('click', this.handleWindowClick, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    if (this.renderer) {
      this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          const nextVisible = entry ? entry.isIntersecting : true;
          const wasPaused = !this.isVisible;
          this.isVisible = nextVisible;
          if (this.isVisible && wasPaused && this.isTabVisible && !this.disposed && !this.env.prefersReducedMotion) {
            this.lastFrameMs = performance.now();
            this.scheduleNextFrame();
          }
        },
        { threshold: 0.02 }
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private cancelScheduledFrame(): void {
    if (this.frameId !== 0) {
      window.cancelAnimationFrame(this.frameId);
      this.frameId = 0;
    }
    if (this.timerId !== 0) {
      window.clearTimeout(this.timerId);
      this.timerId = 0;
    }
  }

  /**
   * Software-WebGL loop pacing: wait for GPU commands via fenceSync before
   * scheduling the next frame with an 80ms breathing gap so the main thread
   * and DOM scrolling remain responsive on GPU-less environments.
   */
  private afterDraw(cb: () => void): void {
    if (!this.renderer || this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = (): void => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.timerId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          this.timerId = window.setTimeout(cb, 80);
        }
      };
      this.timerId = window.setTimeout(poll, 6);
    } else {
      this.timerId = window.setTimeout(cb, 80);
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.isContextLost || !this.isVisible || !this.isTabVisible) return;
    if (this.env.prefersReducedMotion) return;

    this.cancelScheduledFrame();
    if (this.env.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    this.frameId = 0;
    this.timerId = 0;
    if (this.disposed || this.isContextLost || !this.isVisible || !this.isTabVisible) return;

    const now = performance.now();
    const delta = Math.min(Math.max((now - this.lastFrameMs) / 1000, 0.001), 0.08);
    this.lastFrameMs = now;
    this.elapsedSeconds += delta;

    this.renderSingleFrame(delta);

    if (!this.env.prefersReducedMotion) {
      this.scheduleNextFrame();
    }
  };

  private renderSingleFrame(delta: number): void {
    if (
      !this.renderer ||
      !this.scene ||
      !this.camera ||
      !this.sculpture ||
      !this.atmosphere ||
      !this.keyLight ||
      !this.fillLight ||
      !this.rimLight ||
      !this.fog
    ) {
      return;
    }

    const pointer = this.getPointer();
    const scroll = this.getScroll();
    const reduced = this.env.prefersReducedMotion;

    // Throttled hover raycast (<= 16Hz) on non-touch devices
    if (!this.env.isTouchOnly && pointer.active && !reduced) {
      const now = performance.now();
      if (now - this.lastRaycastMs > 60) {
        this.lastRaycastMs = now;
        this.isHovered = this.hitTestSculpture(pointer.clientX, pointer.clientY);
      }
    } else {
      this.isHovered = false;
    }

    // Decay click expansion pulse smoothly
    this.clickPulse = THREE.MathUtils.damp(this.clickPulse, 0, 3.2, delta);
    if (this.clickPulse < 0.002) this.clickPulse = 0;

    // Smoothly interpolate three-point lighting & fog toward active season
    const colorAlpha = 1 - Math.exp(-3.6 * delta);
    _keyTargetColor.set(this.season.keyColor);
    _fillSkyTargetColor.set(this.season.fillSkyColor);
    _fillGroundTargetColor.set(this.season.fillGroundColor);
    _rimTargetColor.set(this.season.rimColor);
    _fogTargetColor.set(this.isDarkMode ? this.season.fogDark : this.season.fogLight);

    this.keyLight.color.lerp(_keyTargetColor, colorAlpha);
    this.keyLight.intensity = THREE.MathUtils.damp(
      this.keyLight.intensity,
      this.season.keyIntensity * (this.isDarkMode ? 0.92 : 1.04),
      4.0,
      delta
    );

    this.fillLight.color.lerp(_fillSkyTargetColor, colorAlpha);
    this.fillLight.groundColor.lerp(_fillGroundTargetColor, colorAlpha);
    this.fillLight.intensity = THREE.MathUtils.damp(
      this.fillLight.intensity,
      this.season.fillIntensity,
      4.0,
      delta
    );

    this.rimLight.color.lerp(_rimTargetColor, colorAlpha);
    this.rimLight.intensity = THREE.MathUtils.damp(
      this.rimLight.intensity,
      this.season.rimIntensity + (this.isHovered ? 0.85 : 0) + this.clickPulse * 1.1,
      5.0,
      delta
    );

    this.fog.color.lerp(_fogTargetColor, colorAlpha);
    this.fog.density = THREE.MathUtils.damp(this.fog.density, this.season.fogDensity, 3.5, delta);

    // Subtle pointer-linked focal rotation (capped to luxury angles)
    const maxYaw = 0.24; // ~13.7 deg
    const maxPitch = 0.14; // ~8 deg
    const targetRotY = reduced ? 0.22 : 0.22 + pointer.ndcX * maxYaw + this.elapsedSeconds * 0.055;
    const targetRotX = reduced ? 0.06 : 0.06 - pointer.ndcY * maxPitch;

    this.sculpture.root.rotation.y = THREE.MathUtils.damp(
      this.sculpture.root.rotation.y,
      targetRotY,
      3.8,
      delta
    );
    this.sculpture.root.rotation.x = THREE.MathUtils.damp(
      this.sculpture.root.rotation.x,
      targetRotX,
      3.8,
      delta
    );

    // Gentle scroll-linked camera depth (Z-axis) & vertical parallax
    const targetCamZ = reduced ? 7.6 : 7.6 + scroll.heroProgress * 1.45;
    const targetCamY = reduced ? 0.35 : 0.35 - scroll.heroProgress * 0.72;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 4.5, delta);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 4.5, delta);
    this.camera.lookAt(0.15, 0.04 - (reduced ? 0 : scroll.heroProgress * 0.25), 0);

    // Update procedural sculpture & atmospheric particles
    this.sculpture.update({
      delta,
      elapsed: this.elapsedSeconds,
      season: this.season,
      hovered: this.isHovered,
      clickPulse: this.clickPulse,
      reducedMotion: reduced,
    });

    this.atmosphere.update({
      delta,
      elapsed: this.elapsedSeconds,
      season: this.season,
      reducedMotion: reduced,
    });

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelScheduledFrame();

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('click', this.handleWindowClick);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.intersectionObserver) {
      this.intersectionObserver.disconnect();
      this.intersectionObserver = null;
    }

    if (this.sculpture) {
      this.sculpture.dispose();
      this.sculpture = null;
    }

    if (this.atmosphere) {
      this.atmosphere.dispose();
      this.atmosphere = null;
    }

    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }

    if (this.scene) {
      this.scene.environment = null;
      this.scene.clear();
      this.scene = null;
    }

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }

    this.camera = null;
    this.keyLight = null;
    this.fillLight = null;
    this.rimLight = null;
    this.fog = null;
  }
}
