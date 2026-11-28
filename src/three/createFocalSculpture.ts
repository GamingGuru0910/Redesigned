import * as THREE from 'three';
import type { Disposable, SeasonAtmosphere } from '../types/motion';

export interface FocalSculptureHandle extends Disposable {
  root: THREE.Group;
  hitProxy: THREE.Mesh;
  update: (params: {
    delta: number;
    elapsed: number;
    season: SeasonAtmosphere;
    hovered: boolean;
    clickPulse: number;
    reducedMotion: boolean;
  }) => void;
}

const _targetEmissive = new THREE.Color();
const _targetRim = new THREE.Color();
const _nodeInactive = new THREE.Color('#2E5F54');

/**
 * Generates a soft procedural radial contact shadow texture on an offscreen canvas.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
    grad.addColorStop(0, 'rgba(6, 20, 18, 0.56)');
    grad.addColorStop(0.52, 'rgba(8, 28, 24, 0.24)');
    grad.addColorStop(1, 'rgba(8, 28, 24, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Builds the procedural multi-part Shororitu Eco-Pavilion & Six-Season Kinetic Astrolabe.
 * Combines matte terraced basalt stone, satin teal-slate roof, brushed brass & emerald
 * orbital rings, six seasonal emblem nodes, and a luminous lantern core.
 */
export function createFocalSculpture(isSoftwareGl: boolean): FocalSculptureHandle {
  const root = new THREE.Group();
  root.name = 'ShororituFocalAssembly';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- Shared Calibrated PBR Materials (metallic/matte roughness contrast >= 0.35) ---
  const matteStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2A3D38',
      roughness: 0.86,
      metalness: 0.06,
    })
  );

  const matteTimberDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#194D3E',
      roughness: 0.72,
      metalness: 0.12,
    })
  );

  const tealRoofMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#135167',
      roughness: 0.38,
      metalness: 0.24,
      clearcoat: 0.45,
      clearcoatRoughness: 0.32,
    })
  );

  const brushedBrassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#D9A24C',
      roughness: 0.2,
      metalness: 0.92,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
    })
  );

  const emeraldMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1B6B4A',
      roughness: 0.28,
      metalness: 0.82,
    })
  );

  const emissiveRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#B8F078',
      emissive: new THREE.Color('#82C241'),
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.4,
    })
  );

  const lanternCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#FFF6DE',
      emissive: new THREE.Color('#82C241'),
      emissiveIntensity: 1.35,
      roughness: 0.18,
      metalness: 0.1,
    })
  );

  const glassPrismMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#DDF6EE',
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: isSoftwareGl ? 0.34 : 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      depthWrite: false,
    })
  );

  // --- Pavilion Core Sub-Group (lifts gently on hover/click) ---
  const pavilionGroup = new THREE.Group();
  root.add(pavilionGroup);

  // 1. Terraced Sreemangal Tea-Hill Stone Plinth (LatheGeometry profile)
  const plinthPoints = [
    new THREE.Vector2(0.0, -0.92),
    new THREE.Vector2(1.42, -0.92),
    new THREE.Vector2(1.36, -0.78),
    new THREE.Vector2(1.16, -0.76),
    new THREE.Vector2(1.12, -0.64),
    new THREE.Vector2(0.94, -0.62),
    new THREE.Vector2(0.0, -0.62),
  ];
  const plinthGeo = trackGeo(new THREE.LatheGeometry(plinthPoints, 8));
  const plinthMesh = new THREE.Mesh(plinthGeo, matteStoneMat);
  plinthMesh.castShadow = !isSoftwareGl;
  plinthMesh.receiveShadow = !isSoftwareGl;
  pavilionGroup.add(plinthMesh);

  // 2. Octagonal Emerald Deck Collar
  const deckGeo = trackGeo(new THREE.CylinderGeometry(0.9, 0.98, 0.12, 8));
  const deckMesh = new THREE.Mesh(deckGeo, matteTimberDeckMat);
  deckMesh.position.y = -0.56;
  deckMesh.castShadow = !isSoftwareGl;
  deckMesh.receiveShadow = !isSoftwareGl;
  pavilionGroup.add(deckMesh);

  // 3. Emissive Rim Accent Collar at Plinth Step
  const baseHaloGeo = trackGeo(new THREE.TorusGeometry(1.15, 0.022, 12, 48));
  const baseHaloMesh = new THREE.Mesh(baseHaloGeo, emissiveRimMat);
  baseHaloMesh.rotation.x = Math.PI / 2;
  baseHaloMesh.position.y = -0.63;
  pavilionGroup.add(baseHaloMesh);

  // 4. Six Brushed Brass Perimeter Columns (standing flush on deck)
  const colGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.052, 0.88, 12));
  const colRadius = 0.72;
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(colGeo, brushedBrassMat);
    col.position.set(Math.cos(angle) * colRadius, -0.06, Math.sin(angle) * colRadius);
    col.castShadow = !isSoftwareGl;
    pavilionGroup.add(col);
  }

  // 5. Glowing Inner Lantern Core + Frosted Architectural Glass Facet Shell
  const coreGeo = trackGeo(new THREE.OctahedronGeometry(0.32, 0));
  const coreMesh = new THREE.Mesh(coreGeo, lanternCoreMat);
  coreMesh.position.y = -0.04;
  pavilionGroup.add(coreMesh);

  const shellGeo = trackGeo(new THREE.OctahedronGeometry(0.46, 0));
  const shellMesh = new THREE.Mesh(shellGeo, glassPrismMat);
  shellMesh.position.y = -0.04;
  shellMesh.renderOrder = 3;
  pavilionGroup.add(shellMesh);

  // 6. Pitched Teal-Slate Eco-Pavilion Roof Canopy (two-tier curved LatheGeometry)
  const roofPoints = [
    new THREE.Vector2(1.24, 0.34),
    new THREE.Vector2(1.18, 0.4),
    new THREE.Vector2(0.84, 0.62),
    new THREE.Vector2(0.56, 0.74),
    new THREE.Vector2(0.62, 0.79),
    new THREE.Vector2(0.34, 1.06),
    new THREE.Vector2(0.06, 1.24),
    new THREE.Vector2(0.0, 1.28),
  ];
  const roofGeo = trackGeo(new THREE.LatheGeometry(roofPoints, 6));
  const roofMesh = new THREE.Mesh(roofGeo, tealRoofMat);
  roofMesh.castShadow = !isSoftwareGl;
  roofMesh.receiveShadow = !isSoftwareGl;
  pavilionGroup.add(roofMesh);

  // 7. Brass Eaves Trim Ring & Lotus Spire Finial
  const eavesTrimGeo = trackGeo(new THREE.TorusGeometry(1.19, 0.026, 12, 6));
  const eavesTrimMesh = new THREE.Mesh(eavesTrimGeo, brushedBrassMat);
  eavesTrimMesh.rotation.x = Math.PI / 2;
  eavesTrimMesh.position.y = 0.36;
  pavilionGroup.add(eavesTrimMesh);

  const finialGeo = trackGeo(new THREE.ConeGeometry(0.075, 0.28, 8));
  const finialMesh = new THREE.Mesh(finialGeo, brushedBrassMat);
  finialMesh.position.y = 1.4;
  pavilionGroup.add(finialMesh);

  // --- Kinetic Six-Season Astrolabe Rings ---
  // 8. Inner Brushed-Brass Meridian Ring
  const innerRingGroup = new THREE.Group();
  innerRingGroup.rotation.set(0.42, 0.2, 0.28);
  root.add(innerRingGroup);

  const innerRingGeo = trackGeo(new THREE.TorusGeometry(1.62, 0.032, 16, 72));
  const innerRingMesh = new THREE.Mesh(innerRingGeo, brushedBrassMat);
  innerRingGroup.add(innerRingMesh);

  const innerRimAccentGeo = trackGeo(new THREE.TorusGeometry(1.67, 0.012, 10, 72));
  const innerRimAccentMesh = new THREE.Mesh(innerRimAccentGeo, emissiveRimMat);
  innerRingGroup.add(innerRimAccentMesh);

  // 9. Outer Emerald-Titanium Ecliptic Ring + 6 Seasonal Emblem Nodes
  const outerRingGroup = new THREE.Group();
  outerRingGroup.rotation.set(-0.34, -0.25, -0.18);
  root.add(outerRingGroup);

  const outerRingGeo = trackGeo(new THREE.TorusGeometry(2.04, 0.038, 16, 84));
  const outerRingMesh = new THREE.Mesh(outerRingGeo, emeraldMetalMat);
  outerRingGroup.add(outerRingMesh);

  const nodeGeo = trackGeo(new THREE.OctahedronGeometry(0.095, 0));
  const seasonalNodes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }> = [];

  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    const nodeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#D8F5E3',
        emissive: new THREE.Color('#2E5F54'),
        emissiveIntensity: 0.45,
        roughness: 0.22,
        metalness: 0.65,
      })
    );
    const nodeMesh = new THREE.Mesh(nodeGeo, nodeMat);
    nodeMesh.position.set(Math.cos(angle) * 2.04, Math.sin(angle) * 2.04, 0);
    outerRingGroup.add(nodeMesh);
    seasonalNodes.push({ mesh: nodeMesh, mat: nodeMat });
  }

  // 10. Grounding Contact Shadow Plane
  const shadowTex = createContactShadowTexture();
  textures.push(shadowTex);
  const shadowPlaneGeo = trackGeo(new THREE.PlaneGeometry(3.4, 3.4));
  const shadowPlaneMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );
  const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -1.16;
  root.add(shadowPlane);

  // 11. Lightweight Invisible Proxy Sphere on Layer 1 for High-Performance Raycasting
  const hitProxyGeo = trackGeo(new THREE.SphereGeometry(2.15, 16, 12));
  const hitProxyMat = trackMat(
    new THREE.MeshBasicMaterial({
      visible: false,
    })
  );
  const hitProxy = new THREE.Mesh(hitProxyGeo, hitProxyMat);
  hitProxy.layers.set(1);
  root.add(hitProxy);

  // Kinetic state variables (smoothly damped each frame)
  let hoverMix = 0;
  let expansionMix = 0;

  return {
    root,
    hitProxy,
    update: ({ delta, elapsed, season, hovered, clickPulse, reducedMotion }) => {
      const dt = Math.min(delta, 0.08);

      // Smoothly damp hover & click expansion
      hoverMix = THREE.MathUtils.damp(hoverMix, hovered ? 1 : 0, 5.5, dt);
      expansionMix = THREE.MathUtils.damp(expansionMix, hovered ? 0.055 : 0, 5.0, dt);

      const pulseBoost = clickPulse * 0.14;
      const targetScale = 1 + expansionMix + pulseBoost;
      root.scale.setScalar(targetScale);

      // Smoothly interpolate emissive seasonal colors
      _targetEmissive.set(season.emissiveColor);
      _targetRim.set(season.rimColor);

      emissiveRimMat.emissive.lerp(_targetRim, 1 - Math.exp(-4.0 * dt));
      lanternCoreMat.emissive.lerp(_targetEmissive, 1 - Math.exp(-4.0 * dt));

      const baseRimGlow = 0.85 + hoverMix * 0.75 + clickPulse * 1.1;
      emissiveRimMat.emissiveIntensity = THREE.MathUtils.damp(
        emissiveRimMat.emissiveIntensity,
        baseRimGlow,
        6.0,
        dt
      );

      const baseCoreGlow = 1.25 + hoverMix * 0.6 + clickPulse * 0.9;
      lanternCoreMat.emissiveIntensity = THREE.MathUtils.damp(
        lanternCoreMat.emissiveIntensity,
        baseCoreGlow,
        6.0,
        dt
      );

      // Highlight the active season's orbital emblem node
      for (let i = 0; i < seasonalNodes.length; i += 1) {
        const { mesh, mat } = seasonalNodes[i];
        const isActive = i === season.nodeIndex;
        const targetNodeScale = isActive ? 1.42 + hoverMix * 0.22 + clickPulse * 0.35 : 0.92;
        const nextScale = THREE.MathUtils.damp(mesh.scale.x, targetNodeScale, 5.5, dt);
        mesh.scale.setScalar(nextScale);

        mat.emissive.lerp(isActive ? _targetRim : _nodeInactive, 1 - Math.exp(-4.5 * dt));
        mat.emissiveIntensity = THREE.MathUtils.damp(
          mat.emissiveIntensity,
          isActive ? 1.55 + hoverMix * 0.6 : 0.35,
          5.5,
          dt
        );
      }

      if (!reducedMotion) {
        // Gentle luxury buoyancy & counter-rotating orbital kinematics
        pavilionGroup.position.y = Math.sin(elapsed * 0.75) * 0.06 + hoverMix * 0.08 + clickPulse * 0.1;
        coreMesh.rotation.y += dt * (0.45 + hoverMix * 0.55);
        shellMesh.rotation.y -= dt * (0.28 + hoverMix * 0.3);

        innerRingGroup.rotation.z += dt * (0.16 + hoverMix * 0.25 + clickPulse * 0.6);
        innerRingGroup.rotation.y = 0.2 + Math.sin(elapsed * 0.38) * 0.14;

        outerRingGroup.rotation.z -= dt * (0.11 + hoverMix * 0.18 + clickPulse * 0.45);
        outerRingGroup.rotation.x = -0.34 + Math.cos(elapsed * 0.32) * 0.08;

        // Subtle sculptural ring spread on hover / click
        const ringSpread = 1 + hoverMix * 0.045 + clickPulse * 0.1;
        innerRingGroup.scale.setScalar(ringSpread);
        outerRingGroup.scale.setScalar(1 + hoverMix * 0.06 + clickPulse * 0.12);
      } else {
        pavilionGroup.position.y = 0;
        innerRingGroup.scale.setScalar(1);
        outerRingGroup.scale.setScalar(1);
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
