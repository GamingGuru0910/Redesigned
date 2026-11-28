import * as THREE from 'three';
import type { Disposable, SeasonAtmosphere } from '../types/motion';

export interface AtmosphereFieldHandle extends Disposable {
  points: THREE.Points;
  update: (params: {
    delta: number;
    elapsed: number;
    season: SeasonAtmosphere;
    reducedMotion: boolean;
  }) => void;
}

const _targetParticleColor = new THREE.Color();

/**
 * Generates a soft circular luminous sprite texture procedurally (zero external assets).
 */
function createParticleSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.12)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Builds a sparse, multi-depth atmospheric particle field across three Z-depth bands
 * (near, mid, far) that gently drifts and tints with the active Bengali season.
 */
export function createAtmosphereField(isSoftwareGl: boolean): AtmosphereFieldHandle {
  const count = isSoftwareGl ? 90 : 140;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    // Distribute across 3 distinct depth bands: far (-9..-5), mid (-4.5..-1), near (-0.5..2.6)
    const band = i % 3;
    const zMin = band === 0 ? -9.0 : band === 1 ? -4.5 : -0.5;
    const zMax = band === 0 ? -5.0 : band === 1 ? -1.0 : 2.5;

    const spreadX = band === 0 ? 15.0 : band === 1 ? 11.5 : 8.5;
    const spreadY = band === 0 ? 9.5 : band === 1 ? 7.5 : 5.5;

    positions[i * 3] = (Math.random() - 0.5) * spreadX;
    positions[i * 3 + 1] = (Math.random() - 0.5) * spreadY;
    positions[i * 3 + 2] = zMin + Math.random() * (zMax - zMin);

    phases[i] = Math.random() * Math.PI * 2;
    speeds[i] = band === 0 ? 0.35 : band === 1 ? 0.65 : 0.95;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const spriteTexture = createParticleSpriteTexture();
  const material = new THREE.PointsMaterial({
    color: new THREE.Color('#D6F5A3'),
    map: spriteTexture,
    size: 0.15,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: true,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'ShororituAtmosphereParticles';

  return {
    points,
    update: ({ delta, elapsed, season, reducedMotion }) => {
      const dt = Math.min(delta, 0.08);

      _targetParticleColor.set(season.particleColor);
      material.color.lerp(_targetParticleColor, 1 - Math.exp(-3.5 * dt));

      if (reducedMotion) return;

      const attr = geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const driftY = season.particleDriftY;

      for (let i = 0; i < count; i += 1) {
        const idx = i * 3;
        const spd = speeds[i];
        const phase = phases[i];

        arr[idx] += Math.sin(elapsed * 0.28 * spd + phase) * dt * 0.09;
        arr[idx + 1] += driftY * spd * dt;

        // Soft vertical wrap so particles stay balanced across the hero viewport
        if (arr[idx + 1] > 4.8) arr[idx + 1] = -4.8;
        if (arr[idx + 1] < -4.8) arr[idx + 1] = 4.8;
      }

      attr.needsUpdate = true;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
      spriteTexture.dispose();
    },
  };
}
