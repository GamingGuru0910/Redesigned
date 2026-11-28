export type SeasonId =
  | 'grishma'
  | 'barsha'
  | 'sharat'
  | 'hemanta'
  | 'sheet'
  | 'basanta';

export interface SeasonAtmosphere {
  id: SeasonId;
  name: string;
  english: string;
  months: string;
  /** Warm/neutral primary directional key light color */
  keyColor: string;
  keyIntensity: number;
  /** Cool ambient hemisphere sky & ground fill */
  fillSkyColor: string;
  fillGroundColor: string;
  fillIntensity: number;
  /** Accent rim light & emissive sculpture highlight */
  rimColor: string;
  rimIntensity: number;
  /** Soft emissive core lantern & ring accent */
  emissiveColor: string;
  /** Atmospheric fog tint for light & dark themes */
  fogLight: string;
  fogDark: string;
  fogDensity: number;
  /** Particle tint and vertical drift bias */
  particleColor: string;
  particleDriftY: number;
  /** UI accent swatch hex (static, no pulsing) */
  swatchHex: string;
  /** Seasonal ring focus index (0..5) */
  nodeIndex: number;
}

export const SEASON_ORDER: readonly SeasonId[] = [
  'basanta',
  'grishma',
  'barsha',
  'sharat',
  'hemanta',
  'sheet',
] as const;

export const SEASON_ATMOSPHERES: Record<SeasonId, SeasonAtmosphere> = {
  basanta: {
    id: 'basanta',
    name: 'Basanta',
    english: 'Spring',
    months: 'Feb – Apr',
    keyColor: '#FFF0D4',
    keyIntensity: 2.3,
    fillSkyColor: '#BFEAD8',
    fillGroundColor: '#183C2E',
    fillIntensity: 0.95,
    rimColor: '#9CE052',
    rimIntensity: 2.1,
    emissiveColor: '#82C241',
    fogLight: '#173A32',
    fogDark: '#091B17',
    fogDensity: 0.048,
    particleColor: '#D6F5A3',
    particleDriftY: 0.14,
    swatchHex: '#82C241',
    nodeIndex: 0,
  },
  grishma: {
    id: 'grishma',
    name: 'Grishma',
    english: 'Summer',
    months: 'Apr – Jun',
    keyColor: '#FFE1B0',
    keyIntensity: 2.6,
    fillSkyColor: '#9ED6E6',
    fillGroundColor: '#2B3624',
    fillIntensity: 0.85,
    rimColor: '#F2A949',
    rimIntensity: 2.2,
    emissiveColor: '#D9822B',
    fogLight: '#1D3B36',
    fogDark: '#101D18',
    fogDensity: 0.044,
    particleColor: '#FFE4A8',
    particleDriftY: 0.18,
    swatchHex: '#D9822B',
    nodeIndex: 1,
  },
  barsha: {
    id: 'barsha',
    name: 'Barsha',
    english: 'Monsoon',
    months: 'Jun – Aug',
    keyColor: '#E3F2F8',
    keyIntensity: 2.0,
    fillSkyColor: '#8ECAE0',
    fillGroundColor: '#0E2D35',
    fillIntensity: 1.15,
    rimColor: '#56D4C4',
    rimIntensity: 2.3,
    emissiveColor: '#2FA99B',
    fogLight: '#10343E',
    fogDark: '#07171E',
    fogDensity: 0.058,
    particleColor: '#B8F0EA',
    particleDriftY: -0.22,
    swatchHex: '#2FA99B',
    nodeIndex: 2,
  },
  sharat: {
    id: 'sharat',
    name: 'Sharat',
    english: 'Autumn',
    months: 'Aug – Oct',
    keyColor: '#FFF5E6',
    keyIntensity: 2.35,
    fillSkyColor: '#C9E6F7',
    fillGroundColor: '#1B3A42',
    fillIntensity: 1.0,
    rimColor: '#9AD4F5',
    rimIntensity: 2.0,
    emissiveColor: '#74C0E8',
    fogLight: '#173A46',
    fogDark: '#0A1A22',
    fogDensity: 0.046,
    particleColor: '#E6F4FC',
    particleDriftY: 0.09,
    swatchHex: '#74C0E8',
    nodeIndex: 3,
  },
  hemanta: {
    id: 'hemanta',
    name: 'Hemanta',
    english: 'Late Autumn',
    months: 'Oct – Dec',
    keyColor: '#FFE4BC',
    keyIntensity: 2.4,
    fillSkyColor: '#B5D7D9',
    fillGroundColor: '#293322',
    fillIntensity: 0.9,
    rimColor: '#E8B858',
    rimIntensity: 2.25,
    emissiveColor: '#D69F3A',
    fogLight: '#1C3530',
    fogDark: '#0E1916',
    fogDensity: 0.052,
    particleColor: '#F5DBA0',
    particleDriftY: 0.06,
    swatchHex: '#D69F3A',
    nodeIndex: 4,
  },
  sheet: {
    id: 'sheet',
    name: 'Sheet',
    english: 'Winter',
    months: 'Dec – Feb',
    keyColor: '#F2F6FF',
    keyIntensity: 2.15,
    fillSkyColor: '#A9CBE6',
    fillGroundColor: '#122933',
    fillIntensity: 1.05,
    rimColor: '#86D6B8',
    rimIntensity: 2.15,
    emissiveColor: '#58BFA0',
    fogLight: '#122E36',
    fogDark: '#06141A',
    fogDensity: 0.062,
    particleColor: '#D4EFEA',
    particleDriftY: -0.08,
    swatchHex: '#58BFA0',
    nodeIndex: 5,
  },
};

export interface MotionEnvironment {
  prefersReducedMotion: boolean;
  isTouchOnly: boolean;
  webglSupported: boolean;
  isSoftwareGl: boolean;
}

export interface PointerState {
  /** Normalized device coordinates (-1..1) */
  ndcX: number;
  ndcY: number;
  /** Raw client coordinates */
  clientX: number;
  clientY: number;
  active: boolean;
}

export interface ScrollSnapshot {
  scrollY: number;
  /** Normalized full-page scroll progress (0..1) */
  pageProgress: number;
  /** Normalized hero scroll progress (0..1) */
  heroProgress: number;
  /** Smoothed scroll velocity in px/frame */
  velocity: number;
}

export interface Disposable {
  dispose: () => void;
}
