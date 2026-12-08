export type WaveThemeId = 'onboarding' | 'chat' | 'materials';

export interface WaveThemePalette {
  id: WaveThemeId;
  deepColor: string;
  crestColor: string;
  accentColor: string;
  wireColor: string;
  wireOpacity: number;
  amplitude: number;
}

export const WAVE_THEME_PALETTES: Record<WaveThemeId, WaveThemePalette> = {
  onboarding: {
    id: 'onboarding',
    deepColor: '#0e1730',
    crestColor: '#6366f1',
    accentColor: '#34d399',
    wireColor: '#818cf8',
    wireOpacity: 0.34,
    amplitude: 1.05,
  },
  chat: {
    id: 'chat',
    deepColor: '#0c1428',
    crestColor: '#4f46e5',
    accentColor: '#38bdf8',
    wireColor: '#6366f1',
    wireOpacity: 0.28,
    amplitude: 0.9,
  },
  materials: {
    id: 'materials',
    deepColor: '#0a1c24',
    crestColor: '#10b981',
    accentColor: '#6366f1',
    wireColor: '#34d399',
    wireOpacity: 0.3,
    amplitude: 0.95,
  },
};

export function getWavePaletteForView(theme: WaveThemeId): WaveThemePalette {
  return WAVE_THEME_PALETTES[theme] ?? WAVE_THEME_PALETTES.chat;
}

/**
 * Converts viewport pointer coordinates into clamped NDC [-1, 1] and
 * world-space wave plane target coordinates so cursor ripples track smoothly.
 */
export function computeCursorWaveTarget(
  clientX: number,
  clientY: number,
  viewportWidth: number,
  viewportHeight: number,
  planeHalfWidth = 14,
  planeHalfDepth = 9.5
): { normX: number; normY: number; worldX: number; worldZ: number } {
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);
  const normX = Math.max(-1, Math.min(1, (clientX / safeW) * 2 - 1));
  const normY = Math.max(-1, Math.min(1, -((clientY / safeH) * 2 - 1)));
  return {
    normX: Number(normX.toFixed(4)),
    normY: Number(normY.toFixed(4)),
    worldX: Number((normX * planeHalfWidth).toFixed(3)),
    worldZ: Number((-normY * planeHalfDepth).toFixed(3)),
  };
}

/**
 * Computes subtle 3D camera parallax position from normalized cursor coordinates
 * so the background wave ocean responds with natural spatial depth.
 */
export function computeWaveCameraParallax(
  normX: number,
  normY: number,
  basePos: { x: number; y: number; z: number } = { x: 0, y: 5.4, z: 12.6 }
): { x: number; y: number; z: number } {
  const cx = Math.max(-1, Math.min(1, normX));
  const cy = Math.max(-1, Math.min(1, normY));
  return {
    x: Number((basePos.x + cx * 1.45).toFixed(3)),
    y: Number((basePos.y + cy * 0.65).toFixed(3)),
    z: Number((basePos.z - Math.abs(cx) * 0.35).toFixed(3)),
  };
}

/**
 * Frame-rate-independent exponential damping helper.
 */
export function dampScalar(current: number, target: number, lambda: number, dt: number): number {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  const t = 1 - Math.exp(-Math.max(0, lambda) * safeDt);
  return current + (target - current) * t;
}
