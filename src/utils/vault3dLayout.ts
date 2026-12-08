export type Vault3DCameraPresetId = 'overview' | 'core' | 'channels' | 'materials';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraPreset {
  id: Vault3DCameraPresetId;
  label: string;
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export interface SpatialNodePlacement<T> {
  item: T;
  index: number;
  angleRad: number;
  position: Vec3Tuple;
}

export const VAULT3D_CAMERA_PRESETS: Record<Vault3DCameraPresetId, CameraPreset> = {
  overview: {
    id: 'overview',
    label: 'Overview',
    position: { x: 0, y: 8.8, z: 16.8 },
    target: { x: 0, y: 0.9, z: 0 },
  },
  core: {
    id: 'core',
    label: 'Core',
    position: { x: 3.6, y: 3.6, z: 5.8 },
    target: { x: 0, y: 2.0, z: 0 },
  },
  channels: {
    id: 'channels',
    label: 'Channels',
    position: { x: 0, y: 6.4, z: 11.4 },
    target: { x: 0, y: 1.1, z: 0.2 },
  },
  materials: {
    id: 'materials',
    label: 'Materials',
    position: { x: -8.5, y: 7.2, z: 13.4 },
    target: { x: 0, y: 1.0, z: 0 },
  },
};

/**
 * Arranges interactive nodes evenly around a circular spatial ring at a given
 * radius and base height, starting from the front-facing angle so hero nodes
 * appear cleanly framed toward the initial camera.
 */
export function computeRingNodes<T>(
  items: readonly T[],
  radius: number,
  baseY: number,
  startAngleRad = Math.PI * 0.5
): SpatialNodePlacement<T>[] {
  if (items.length === 0) return [];
  const step = (Math.PI * 2) / items.length;
  return items.map((item, index) => {
    const angleRad = startAngleRad + index * step;
    return {
      item,
      index,
      angleRad,
      position: {
        x: Math.cos(angleRad) * radius,
        y: baseY,
        z: Math.sin(angleRad) * radius,
      },
    };
  });
}

/**
 * Computes clamped exploded-view radial & vertical separation factor (0..1).
 */
export function computeExplodedOffset(
  baseValue: number,
  explodeFactor: number,
  deltaAmount: number
): number {
  const clamped = Math.max(0, Math.min(1, explodeFactor));
  return baseValue + clamped * deltaAmount;
}

/**
 * Computes clamped 3D tilt angles (degrees) for pointer coordinates normalized
 * across an element's bounding box (0..1).
 */
export function computeCardTiltAngles(
  normX: number,
  normY: number,
  maxTiltDeg = 7
): { rotateX: number; rotateY: number; glareX: number; glareY: number } {
  const cx = Math.max(0, Math.min(1, normX));
  const cy = Math.max(0, Math.min(1, normY));
  const rotateY = (cx - 0.5) * 2 * maxTiltDeg;
  const rotateX = (0.5 - cy) * 2 * maxTiltDeg;
  return {
    rotateX: Number(rotateX.toFixed(2)),
    rotateY: Number(rotateY.toFixed(2)),
    glareX: Math.round(cx * 100),
    glareY: Math.round(cy * 100),
  };
}
