import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Hash,
  Layers,
  Menu,
  Pause,
  Play,
  RotateCcw,
  Users,
} from 'lucide-react';
import type { Channel, MaterialListing, UserProfile } from '../types/index';
import {
  computeExplodedOffset,
  computeRingNodes,
  VAULT3D_CAMERA_PRESETS,
  type Vault3DCameraPresetId,
} from '../utils/vault3dLayout';

interface Vault3DWorkspaceProps {
  user: UserProfile;
  channels: Channel[];
  materials: MaterialListing[];
  onOpenChannel: (channelId: string) => void;
  onOpenMaterial: (material: MaterialListing) => void;
  onOpenMobileNav: () => void;
  onOpenMobilePeers: () => void;
}

interface InteractiveNodeMeta {
  kind: 'channel' | 'material' | 'core';
  id: string;
  title: string;
  subtitle: string;
  accent: string;
  channelId?: string;
  material?: MaterialListing;
}

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
    grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
    grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.35)');
    grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createFloorGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0b101d';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle fine grid
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Primary border line
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 510, 510);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createLabelPlateTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rounded crisp dark plate
    ctx.fillStyle = '#0e1526';
    ctx.beginPath();
    ctx.roundRect(6, 6, 500, 132, 22);
    ctx.fill();

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(6, 6, 500, 132, 22);
    ctx.stroke();

    // Left accent strip
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.roundRect(22, 26, 8, 92, 4);
    ctx.fill();

    // Main title
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    const clippedTitle = title.length > 22 ? `${title.slice(0, 21)}…` : title;
    ctx.fillText(clippedTitle, 46, 68);

    // Subtitle
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 22px "JetBrains Mono", monospace';
    const clippedSub = subtitle.length > 30 ? `${subtitle.slice(0, 29)}…` : subtitle;
    ctx.fillText(clippedSub, 46, 108);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createMaterialSlabTexture(
  mat: MaterialListing,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 384, 480);
    grad.addColorStop(0, '#131d33');
    grad.addColorStop(1, '#0b101d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 384, 480);

    // Top emerald bar
    ctx.fillStyle = '#10b981';
    ctx.fillRect(0, 0, 384, 14);

    // Category label
    ctx.fillStyle = '#34d399';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText(mat.category.toUpperCase(), 28, 66);

    ctx.fillStyle = '#818cf8';
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(mat.semester, 28, 98);

    // Title wrapped
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
    const words = mat.title.split(' ');
    let line = '';
    let y = 166;
    let linesDrawn = 0;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 328 && line) {
        ctx.fillText(line, 28, y);
        line = w;
        y += 38;
        linesDrawn++;
        if (linesDrawn >= 3) break;
      } else {
        line = test;
      }
    }
    if (linesDrawn < 3 && line) {
      ctx.fillText(line, 28, y);
    }

    // Bottom info card
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    ctx.beginPath();
    ctx.roundRect(24, 344, 336, 108, 16);
    ctx.fill();

    ctx.fillStyle = '#6ee7b7';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText(mat.priceLabel.slice(0, 22), 40, 388);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText(`@${mat.seniorHandle.slice(0, 22)}`, 40, 428);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Reusable zero-GC math scratchpads
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _rayPointer = new THREE.Vector2();
const _dummyObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _groundHit = new THREE.Vector3();

const HUB_WAVE_VERT = `
  uniform float uTime;
  uniform vec2 uCursorXZ;
  uniform float uCursorEnergy;
  uniform vec2 uClickXZ;
  uniform float uClickAge;

  varying float vElevation;
  varying float vGlow;
  varying float vRadialFade;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec2 p = wp.xz;

    float swell = sin(p.x * 0.42 + uTime * 0.9) * cos(p.y * 0.42 - uTime * 0.7) * 0.14;
    float dCursor = length(p - uCursorXZ);
    float cursorLift = exp(-dCursor * dCursor * 0.11) * 0.62 * uCursorEnergy;
    float cursorRipple = sin(dCursor * 2.2 - uTime * 4.6) * exp(-dCursor * 0.34) * 0.16 * uCursorEnergy;

    float dClick = length(p - uClickXZ);
    float rClick = uClickAge * 8.5;
    float ringBand = exp(-pow(dClick - rClick, 2.0) * 0.65);
    float ringDecay = exp(-uClickAge * 1.6) * step(0.001, uClickAge);
    float clickWave = sin((dClick - rClick) * 3.0) * ringBand * ringDecay * 0.38;

    float elev = swell + cursorLift + cursorRipple + clickWave;
    wp.y += elev;

    vElevation = elev;
    vGlow = clamp(exp(-dCursor * dCursor * 0.09) * uCursorEnergy + ringBand * ringDecay, 0.0, 1.3);
    float distFromCenter = length(p);
    vRadialFade = (1.0 - smoothstep(10.5, 16.5, distFromCenter)) * smoothstep(1.3, 2.6, distFromCenter);

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const HUB_WAVE_FRAG = `
  varying float vElevation;
  varying float vGlow;
  varying float vRadialFade;

  void main() {
    vec3 indigo = vec3(0.42, 0.48, 0.98);
    vec3 emerald = vec3(0.20, 0.85, 0.62);
    float crest = smoothstep(-0.1, 0.45, vElevation);
    vec3 col = mix(indigo, emerald, clamp(crest * 0.55 + vGlow * 0.5, 0.0, 1.0));
    float alpha = (0.14 + crest * 0.24 + vGlow * 0.36) * vRadialFade;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
  }
`;

export const Vault3DWorkspace: React.FC<Vault3DWorkspaceProps> = ({
  user,
  channels,
  materials,
  onOpenChannel,
  onOpenMaterial,
  onOpenMobileNav,
  onOpenMobilePeers,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [activePreset, setActivePreset] = useState<Vault3DCameraPresetId>('overview');
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [autoSpin, setAutoSpin] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [selectedNode, setSelectedNode] = useState<InteractiveNodeMeta>({
    kind: 'core',
    id: 'vault-core',
    title: 'CampusVault E2EE Core',
    subtitle: `${channels.length} channels · ${materials.length} study items · Click any 3D node`,
    accent: '#818cf8',
  });

  // Mutable refs so React UI updates never tear down WebGLRenderer
  const explodeRef = useRef<number>(explodeFactor);
  const autoSpinRef = useRef<boolean>(autoSpin);
  const userHandleRef = useRef<string>(user.handle);
  userHandleRef.current = user.handle;
  const cameraGoalRef = useRef<{
    active: boolean;
    pos: { x: number; y: number; z: number };
    target: { x: number; y: number; z: number };
  }>({
    active: false,
    pos: { ...VAULT3D_CAMERA_PRESETS.overview.position },
    target: { ...VAULT3D_CAMERA_PRESETS.overview.target },
  });
  const callbacksRef = useRef({ onOpenChannel, onOpenMaterial });
  callbacksRef.current = { onOpenChannel, onOpenMaterial };

  useEffect(() => {
    explodeRef.current = explodeFactor;
  }, [explodeFactor]);

  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);

  // Keyboard shortcut 'H' to toggle cinema/zen dock collapse
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key.toLowerCase() === 'h') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const triggerCameraPreset = (presetId: Vault3DCameraPresetId) => {
    const preset = VAULT3D_CAMERA_PRESETS[presetId];
    setActivePreset(presetId);
    cameraGoalRef.current = {
      active: true,
      pos: { ...preset.position },
      target: { ...preset.target },
    };
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f19);
    scene.fog = new THREE.FogExp2(0x0b0f19, 0.026);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    const initialPreset = VAULT3D_CAMERA_PRESETS.overview;
    camera.position.set(
      initialPreset.position.x,
      initialPreset.position.y,
      initialPreset.position.z
    );

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Studio PBR environment reflection (mandatory on all devices)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(
      initialPreset.target.x,
      initialPreset.target.y,
      initialPreset.target.z
    );
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4.2;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minPolarAngle = Math.PI * 0.12;
    controls.update();

    const cancelCameraGoal = () => {
      cameraGoalRef.current.active = false;
    };
    controls.addEventListener('start', cancelCameraGoal);

    // Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x93a8ff, 0x0f172a, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1de, 2.0);
    keyLight.position.set(8, 14, 9);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 36;
      const d = 12;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x34d399, 1.05);
    rimLight.position.set(-10, 8, -8);
    scene.add(rimLight);

    const coreLight = new THREE.PointLight(0x6366f1, 2.2, 16, 1.6);
    coreLight.position.set(0, 2.6, 0);
    scene.add(coreLight);

    // Track disposable resources
    const geometries: THREE.BufferGeometry[] = [];
    const materialsList: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materialsList.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    // 1. Spatial Ground Deck & Orbital Tracks
    const floorTex = trackTex(createFloorGridTexture(maxAniso));
    const floorGeo = trackGeo(new THREE.CircleGeometry(28, 64));
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        color: 0xffffff,
        roughness: 0.84,
        metalness: 0.14,
      })
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    // Interactive cursor-reactive 3D wave lattice floating gently above the orbital deck
    const hubWaveUniforms = {
      uTime: { value: 0 },
      uCursorXZ: { value: new THREE.Vector2(3.5, 2.0) },
      uCursorEnergy: { value: 0.65 },
      uClickXZ: { value: new THREE.Vector2(0, 0) },
      uClickAge: { value: 0 },
    };
    const hubWaveGeo = trackGeo(new THREE.PlaneGeometry(34, 34, 52, 52));
    hubWaveGeo.rotateX(-Math.PI / 2);
    const hubWaveMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: hubWaveUniforms,
        vertexShader: HUB_WAVE_VERT,
        fragmentShader: HUB_WAVE_FRAG,
        wireframe: true,
        transparent: true,
        depthWrite: false,
      })
    );
    const hubWaveMesh = new THREE.Mesh(hubWaveGeo, hubWaveMat);
    hubWaveMesh.position.y = 0.045;
    scene.add(hubWaveMesh);

    const ringTrackMatIndigo = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6366f1,
        emissive: 0x3730a3,
        emissiveIntensity: 0.65,
        roughness: 0.3,
        metalness: 0.7,
      })
    );
    const ringTrackMatEmerald = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x065f46,
        emissiveIntensity: 0.55,
        roughness: 0.35,
        metalness: 0.7,
      })
    );

    const innerTrack = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(4.72, 4.82, 72)),
      ringTrackMatIndigo
    );
    innerTrack.rotation.x = -Math.PI / 2;
    innerTrack.position.y = 0.025;
    scene.add(innerTrack);

    const outerTrack = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(7.72, 7.82, 84)),
      ringTrackMatEmerald
    );
    outerTrack.rotation.x = -Math.PI / 2;
    outerTrack.position.y = 0.025;
    scene.add(outerTrack);

    // 2. Central Composite 3D CampusVault Core (9 distinct PBR parts)
    const vaultCoreGroup = new THREE.Group();
    scene.add(vaultCoreGroup);

    const shadowTex = trackTex(createRadialShadowTexture());
    const contactShadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    const coreShadow = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(2.55, 40)),
      contactShadowMat
    );
    coreShadow.rotation.x = -Math.PI / 2;
    coreShadow.position.y = 0.015;
    vaultCoreGroup.add(coreShadow);

    const obsidianMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.76,
        metalness: 0.25,
      })
    );
    const brushedTitaniumMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.22,
        metalness: 0.92,
      })
    );
    const indigoMetalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6366f1,
        emissive: 0x312e81,
        emissiveIntensity: 0.5,
        roughness: 0.24,
        metalness: 0.85,
      })
    );
    const emeraldMetalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x065f46,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.88,
      })
    );

    // Base plinth (bottom-center grounded at y = 0)
    const basePlinth = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.72, 1.98, 0.36, 8)),
      obsidianMat
    );
    basePlinth.position.y = 0.18;
    basePlinth.castShadow = !isSoftwareGl;
    basePlinth.receiveShadow = !isSoftwareGl;
    vaultCoreGroup.add(basePlinth);

    const collarRing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.42, 1.56, 0.2, 8)),
      brushedTitaniumMat
    );
    collarRing.position.y = 0.46;
    collarRing.castShadow = !isSoftwareGl;
    vaultCoreGroup.add(collarRing);

    const luminousDeck = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.26, 0.055, 16, 48)),
      indigoMetalMat
    );
    luminousDeck.rotation.x = Math.PI / 2;
    luminousDeck.position.y = 0.58;
    vaultCoreGroup.add(luminousDeck);

    // 4 machined structural struts
    const pylonGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.9, 0.22));
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const pylon = new THREE.Mesh(pylonGeo, brushedTitaniumMat);
      pylon.position.set(Math.cos(angle) * 1.18, 0.92, Math.sin(angle) * 1.18);
      pylon.rotation.y = -angle;
      pylon.rotation.z = 0.22;
      pylon.castShadow = !isSoftwareGl;
      vaultCoreGroup.add(pylon);
    }

    // Floating security assembly (explodes vertically when Explode slider moves)
    const coreAssembly = new THREE.Group();
    coreAssembly.position.y = 2.05;
    vaultCoreGroup.add(coreAssembly);

    const outerGimbal = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.24, 0.06, 18, 64)),
      brushedTitaniumMat
    );
    outerGimbal.castShadow = !isSoftwareGl;
    coreAssembly.add(outerGimbal);

    const innerGimbal = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.94, 0.048, 16, 56)),
      emeraldMetalMat
    );
    innerGimbal.rotation.x = Math.PI / 3;
    coreAssembly.add(innerGimbal);

    const crystalShellMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x818cf8,
        roughness: 0.08,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        transmission: isSoftwareGl ? 0 : 0.72,
        thickness: 1.2,
        ior: 1.5,
        transparent: true,
        opacity: isSoftwareGl ? 0.38 : 0.9,
        depthWrite: false,
      })
    );
    const crystalShell = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.68, 0)),
      crystalShellMat
    );
    crystalShell.renderOrder = 2;
    coreAssembly.add(crystalShell);

    const innerCore = new THREE.Mesh(
      trackGeo(new THREE.IcosahedronGeometry(0.36, 0)),
      emeraldMetalMat
    );
    coreAssembly.add(innerCore);

    // Clickable proxy for the central Vault Core
    const interactables: THREE.Object3D[] = [];
    const proxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
    const coreProxy = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.4, 12, 12)), proxyMat);
    coreProxy.position.y = 2.05;
    coreProxy.userData.meta = {
      kind: 'core',
      id: 'vault-core',
      title: 'CampusVault E2EE Core',
      subtitle: `AES-256-GCM active · GuardBot protecting ${userHandleRef.current}`,
      accent: '#818cf8',
    } satisfies InteractiveNodeMeta;
    vaultCoreGroup.add(coreProxy);
    interactables.push(coreProxy);

    // 3. Inner Ring: Interactive 3D Campus Channel Beacons
    const channelPlacements = computeRingNodes(channels, 4.8, 0, Math.PI * 0.5);
    const channelBeaconEntries: Array<{
      group: THREE.Group;
      beacon: THREE.Mesh;
      basePos: { x: number; z: number };
      angle: number;
      phase: number;
      baseEmissive: number;
    }> = [];

    const chBaseGeo = trackGeo(new THREE.CylinderGeometry(0.54, 0.64, 0.24, 6));
    const chCollarGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.44, 0.14, 6));
    const chCrystalGeo = trackGeo(new THREE.OctahedronGeometry(0.38, 0));
    const chLabelGeo = trackGeo(new THREE.PlaneGeometry(2.05, 0.58));
    const chShadowGeo = trackGeo(new THREE.CircleGeometry(0.82, 24));
    const chProxyGeo = trackGeo(new THREE.CylinderGeometry(0.82, 0.82, 2.2, 10));

    channelPlacements.forEach((placement, idx) => {
      const ch = placement.item;
      const g = new THREE.Group();
      g.position.set(placement.position.x, 0, placement.position.z);
      scene.add(g);

      const shadow = new THREE.Mesh(chShadowGeo, contactShadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      g.add(shadow);

      const base = new THREE.Mesh(chBaseGeo, obsidianMat);
      base.position.y = 0.12;
      base.castShadow = !isSoftwareGl;
      g.add(base);

      const collar = new THREE.Mesh(chCollarGeo, brushedTitaniumMat);
      collar.position.y = 0.31;
      g.add(collar);

      const beaconMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x818cf8,
          emissive: 0x4f46e5,
          emissiveIntensity: 0.65,
          roughness: 0.18,
          metalness: 0.78,
        })
      );
      const beacon = new THREE.Mesh(chCrystalGeo, beaconMat);
      beacon.position.y = 1.05;
      beacon.castShadow = !isSoftwareGl;
      g.add(beacon);

      const labelTex = trackTex(
        createLabelPlateTexture(ch.name, `${ch.memberCount} peers online`, '#6366f1', maxAniso)
      );
      const labelMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: labelTex,
          transparent: true,
          side: THREE.DoubleSide,
        })
      );
      const labelPlane = new THREE.Mesh(chLabelGeo, labelMat);
      labelPlane.position.y = 1.92;
      g.add(labelPlane);
      labelPlane.userData.billboard = true;

      const proxy = new THREE.Mesh(chProxyGeo, proxyMat);
      proxy.position.y = 1.1;
      proxy.userData.meta = {
        kind: 'channel',
        id: ch.id,
        channelId: ch.id,
        title: ch.name,
        subtitle: `${ch.description} (${ch.memberCount} peers)`,
        accent: '#818cf8',
      } satisfies InteractiveNodeMeta;
      proxy.userData.highlightMat = beaconMat;
      g.add(proxy);
      interactables.push(proxy);

      channelBeaconEntries.push({
        group: g,
        beacon,
        basePos: { x: placement.position.x, z: placement.position.z },
        angle: placement.angleRad,
        phase: idx * 1.1,
        baseEmissive: 0.65,
      });
    });

    // 4. Outer Ring: Interactive 3D Study Material Showcases
    const visibleMaterials = materials.slice(0, 6);
    const matPlacements = computeRingNodes(visibleMaterials, 7.8, 0, Math.PI * 0.22);
    const materialEntries: Array<{
      group: THREE.Group;
      slab: THREE.Mesh;
      basePos: { x: number; z: number };
      angle: number;
      phase: number;
    }> = [];

    const matPlinthGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.74, 0.22, 8));
    const matStemGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 0.68, 12));
    const matSlabGeo = trackGeo(new THREE.BoxGeometry(1.18, 1.48, 0.14));
    const matSideMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.35,
        metalness: 0.8,
      })
    );
    const matProxyGeo = trackGeo(new THREE.CylinderGeometry(0.95, 0.95, 2.3, 10));

    matPlacements.forEach((placement, idx) => {
      const item = placement.item;
      const g = new THREE.Group();
      g.position.set(placement.position.x, 0, placement.position.z);
      scene.add(g);

      const shadow = new THREE.Mesh(chShadowGeo, contactShadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      g.add(shadow);

      const plinth = new THREE.Mesh(matPlinthGeo, obsidianMat);
      plinth.position.y = 0.11;
      plinth.castShadow = !isSoftwareGl;
      g.add(plinth);

      const stem = new THREE.Mesh(matStemGeo, emeraldMetalMat);
      stem.position.y = 0.56;
      g.add(stem);

      const frontTex = trackTex(createMaterialSlabTexture(item, maxAniso));
      const faceMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: frontTex,
          color: 0xffffff,
          roughness: 0.36,
          metalness: 0.18,
          emissive: 0x064e3b,
          emissiveIntensity: 0.18,
        })
      );
      const slab = new THREE.Mesh(matSlabGeo, [
        matSideMat,
        matSideMat,
        matSideMat,
        matSideMat,
        faceMat,
        faceMat,
      ]);
      slab.position.y = 1.62;
      slab.lookAt(0, 1.62, 0);
      slab.rotateY(Math.PI);
      slab.castShadow = !isSoftwareGl;
      g.add(slab);

      const proxy = new THREE.Mesh(matProxyGeo, proxyMat);
      proxy.position.y = 1.25;
      proxy.userData.meta = {
        kind: 'material',
        id: item.id,
        material: item,
        title: item.title,
        subtitle: `${item.semester} · ${item.priceLabel} · Pickup: ${item.pickupSpot}`,
        accent: '#34d399',
      } satisfies InteractiveNodeMeta;
      proxy.userData.highlightMat = faceMat;
      g.add(proxy);
      interactables.push(proxy);

      materialEntries.push({
        group: g,
        slab,
        basePos: { x: placement.position.x, z: placement.position.z },
        angle: placement.angleRad,
        phase: idx * 0.9 + 0.5,
      });
    });

    // 5. Instanced Orbiting Encryption Motes (1 draw call)
    const moteCount = 48;
    const moteGeo = trackGeo(new THREE.OctahedronGeometry(0.085, 0));
    const moteMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x4f46e5,
        emissiveIntensity: 0.7,
        roughness: 0.25,
        metalness: 0.7,
      })
    );
    const moteInstanced = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    moteInstanced.frustumCulled = false;
    const moteSeeds: Array<{ radius: number; y: number; speed: number; angle: number; scale: number }> = [];
    const palette = [0x818cf8, 0x34d399, 0x38bdf8];
    for (let i = 0; i < moteCount; i++) {
      const seed = {
        radius: 2.4 + (i % 8) * 0.95,
        y: 1.0 + ((i * 37) % 100) * 0.036,
        speed: 0.14 + (i % 5) * 0.04,
        angle: (i / moteCount) * Math.PI * 2,
        scale: 0.75 + (i % 4) * 0.18,
      };
      moteSeeds.push(seed);
      _dummyObj.position.set(
        Math.cos(seed.angle) * seed.radius,
        seed.y,
        Math.sin(seed.angle) * seed.radius
      );
      _dummyObj.scale.setScalar(seed.scale);
      _dummyObj.updateMatrix();
      moteInstanced.setMatrixAt(i, _dummyObj.matrix);
      _tmpColor.setHex(palette[i % palette.length]);
      moteInstanced.setColorAt(i, _tmpColor);
    }
    moteInstanced.instanceMatrix.needsUpdate = true;
    if (moteInstanced.instanceColor) moteInstanced.instanceColor.needsUpdate = true;
    moteInstanced.computeBoundingSphere();
    scene.add(moteInstanced);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for hover highlight & click-to-navigate
    const raycaster = new THREE.Raycaster();
    let hoveredProxy: THREE.Object3D | null = null;
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheck = 0;

    const updatePointerFromEvent = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _rayPointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _rayPointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const setHighlight = (proxy: THREE.Object3D | null, active: boolean) => {
      if (!proxy) return;
      const mat = proxy.userData.highlightMat as THREE.MeshStandardMaterial | undefined;
      if (mat) {
        mat.emissiveIntensity = active ? 1.45 : proxy.userData.meta?.kind === 'material' ? 0.18 : 0.65;
      }
    };

    const cursorWaveTarget = { x: 3.5, z: 2.0, energy: 0.65 };
    const cursorWaveSmooth = { x: 3.5, z: 2.0, energy: 0.65 };
    let hubClickAge = 0;

    const onPointerMove = (e: PointerEvent) => {
      updatePointerFromEvent(e);
      raycaster.setFromCamera(_rayPointer, camera);

      // Track cursor intersection on ground plane for smooth 3D wave ripples
      if (raycaster.ray.intersectPlane(_groundPlane, _groundHit)) {
        cursorWaveTarget.x = THREE.MathUtils.clamp(_groundHit.x, -14, 14);
        cursorWaveTarget.z = THREE.MathUtils.clamp(_groundHit.z, -14, 14);
        cursorWaveTarget.energy = 1.25;
      }

      const now = performance.now();
      if (now - lastHoverCheck < 55) return;
      lastHoverCheck = now;
      const hits = raycaster.intersectObjects(interactables, false);
      const hitObj = hits.length > 0 ? hits[0].object : null;

      if (hitObj !== hoveredProxy) {
        setHighlight(hoveredProxy, false);
        hoveredProxy = hitObj;
        setHighlight(hoveredProxy, true);
        renderer.domElement.style.cursor = hoveredProxy ? 'pointer' : 'grab';
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      updatePointerFromEvent(e);
      raycaster.setFromCamera(_rayPointer, camera);
      if (raycaster.ray.intersectPlane(_groundPlane, _groundHit)) {
        hubWaveUniforms.uClickXZ.value.set(
          THREE.MathUtils.clamp(_groundHit.x, -14, 14),
          THREE.MathUtils.clamp(_groundHit.z, -14, 14)
        );
        hubClickAge = 0.01;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const dragDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dragDist > 6) return;
      updatePointerFromEvent(e);
      raycaster.setFromCamera(_rayPointer, camera);
      const hits = raycaster.intersectObjects(interactables, false);
      if (hits.length === 0) return;

      const meta = hits[0].object.userData.meta as InteractiveNodeMeta | undefined;
      if (!meta) return;
      setSelectedNode(meta);
    };

    const onDoubleClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _rayPointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _rayPointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayPointer, camera);
      const hits = raycaster.intersectObjects(interactables, false);
      if (hits.length === 0) return;
      const meta = hits[0].object.userData.meta as InteractiveNodeMeta | undefined;
      if (!meta) return;
      if (meta.kind === 'channel' && meta.channelId) {
        callbacksRef.current.onOpenChannel(meta.channelId);
      } else if (meta.kind === 'material' && meta.material) {
        callbacksRef.current.onOpenMaterial(meta.material);
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 280);
      const h = Math.max(entry.contentRect.height, 280);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Paced Animation Loop (afterDraw on software WebGL, rAF on GPU)
    let disposed = false;
    let frameId = 0;
    let smoothedExplode = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 100);
      }
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      if (autoSpinRef.current) {
        elapsed += dt;
      }

      // Animate cursor-reactive 3D wave mesh across the orbital floor
      hubWaveUniforms.uTime.value = elapsed;
      cursorWaveSmooth.x = THREE.MathUtils.damp(cursorWaveSmooth.x, cursorWaveTarget.x, 7, dt);
      cursorWaveSmooth.z = THREE.MathUtils.damp(cursorWaveSmooth.z, cursorWaveTarget.z, 7, dt);
      cursorWaveTarget.energy = THREE.MathUtils.damp(cursorWaveTarget.energy, 0.65, 1.8, dt);
      cursorWaveSmooth.energy = THREE.MathUtils.damp(
        cursorWaveSmooth.energy,
        cursorWaveTarget.energy,
        6,
        dt
      );
      hubWaveUniforms.uCursorXZ.value.set(cursorWaveSmooth.x, cursorWaveSmooth.z);
      hubWaveUniforms.uCursorEnergy.value = cursorWaveSmooth.energy;
      if (hubClickAge > 0) {
        hubClickAge += dt;
        if (hubClickAge > 2.8) hubClickAge = 0;
      }
      hubWaveUniforms.uClickAge.value = hubClickAge;

      // Smooth exponential exploded-view interpolation
      smoothedExplode = THREE.MathUtils.damp(smoothedExplode, explodeRef.current, 6, dt);

      // Animate central composite Vault Core
      coreAssembly.position.y = computeExplodedOffset(2.05, smoothedExplode, 1.35);
      outerGimbal.rotation.y = elapsed * 0.45;
      outerGimbal.rotation.x = Math.sin(elapsed * 0.4) * 0.28;
      innerGimbal.rotation.z = -elapsed * 0.65;
      innerGimbal.rotation.y = elapsed * 0.55;
      crystalShell.rotation.y = -elapsed * 0.35;
      crystalShell.position.y = computeExplodedOffset(0, smoothedExplode, 0.48);
      innerCore.rotation.x = elapsed * 0.8;
      innerCore.rotation.y = elapsed * 0.9;
      innerCore.position.y = computeExplodedOffset(0, smoothedExplode, -0.35);

      // Animate inner channel ring
      for (const entry of channelBeaconEntries) {
        const rad = computeExplodedOffset(4.8, smoothedExplode, 1.15);
        entry.group.position.x = Math.cos(entry.angle) * rad;
        entry.group.position.z = Math.sin(entry.angle) * rad;
        entry.beacon.position.y =
          computeExplodedOffset(1.05, smoothedExplode, 0.55) +
          Math.sin(elapsed * 1.8 + entry.phase) * 0.08;
        entry.beacon.rotation.y = elapsed * 0.9 + entry.phase;

        // Billboard labels smoothly toward camera
        entry.group.children.forEach((child) => {
          if (child.userData.billboard) {
            child.lookAt(camera.position);
          }
        });
      }

      // Animate outer study material ring
      for (const entry of materialEntries) {
        const rad = computeExplodedOffset(7.8, smoothedExplode, 1.7);
        entry.group.position.x = Math.cos(entry.angle) * rad;
        entry.group.position.z = Math.sin(entry.angle) * rad;
        entry.slab.position.y =
          computeExplodedOffset(1.62, smoothedExplode, 0.68) +
          Math.sin(elapsed * 1.4 + entry.phase) * 0.06;
      }

      // Update instanced orbiting motes
      for (let i = 0; i < moteCount; i++) {
        const s = moteSeeds[i];
        const a = s.angle + elapsed * s.speed;
        const r = computeExplodedOffset(s.radius, smoothedExplode, 1.2);
        _dummyObj.position.set(
          Math.cos(a) * r,
          s.y + Math.sin(elapsed + i) * 0.18 + smoothedExplode * 0.8,
          Math.sin(a) * r
        );
        _dummyObj.rotation.set(a, a * 0.7, 0);
        _dummyObj.scale.setScalar(s.scale);
        _dummyObj.updateMatrix();
        moteInstanced.setMatrixAt(i, _dummyObj.matrix);
      }
      moteInstanced.instanceMatrix.needsUpdate = true;

      // Smooth exponential camera preset transition
      if (cameraGoalRef.current.active) {
        const g = cameraGoalRef.current;
        _camGoalPos.set(g.pos.x, g.pos.y, g.pos.z);
        _camGoalTarget.set(g.target.x, g.target.y, g.target.z);
        const alpha = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(_camGoalPos, alpha);
        controls.target.lerp(_camGoalTarget, alpha);
        if (
          camera.position.distanceTo(_camGoalPos) < 0.05 &&
          controls.target.distanceTo(_camGoalTarget) < 0.05
        ) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          cameraGoalRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    // Draw first frame immediately and mark ready
    renderer.render(scene, camera);
    setSceneReady(true);
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelCameraGoal);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);

      geometries.forEach((g) => g.dispose());
      materialsList.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [channels, materials]);

  return (
    <section
      aria-label="3D CampusVault Spatial Hub"
      data-vault3d-ready={sceneReady ? 'true' : 'false'}
      data-vault3d-preset={activePreset}
      className="flex-1 flex flex-col min-w-0 h-screen bg-[#0B0F19] relative overflow-hidden"
    >
      {/* Dedicated WebGL Mount Container (isolated from React HUD overlays) */}
      <div
        ref={mountRef}
        data-testid="vault3d-canvas-container"
        className="absolute inset-0 w-full h-full"
      />

      {webglError && (
        <div className="relative z-10 flex-1 flex items-center justify-center p-6">
          <div className="max-w-md rounded-2xl bg-[#111827] border border-white/10 p-6 text-center space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              3D Graphics Unavailable on This Device
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Your browser could not initialize WebGL for the 3D CampusVault Hub. You can still use
              Campus Channels and Study Materials directly below.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {channels[0] && (
                <button
                  type="button"
                  onClick={() => onOpenChannel(channels[0].id)}
                  className="px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-medium text-white"
                >
                  Open {channels[0].name}
                </button>
              )}
              {materials[0] && (
                <button
                  type="button"
                  onClick={() => onOpenMaterial(materials[0])}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-xs font-medium text-emerald-200"
                >
                  Open Study Materials
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Header Bar (No backdrop-filter over active WebGL!) */}
      <header className="relative z-10 pointer-events-none p-4 sm:p-5 flex items-start justify-between gap-3">
        <div className="pointer-events-auto inline-flex items-center gap-3 rounded-2xl bg-[#0D1322]/95 border border-white/10 px-4 py-2.5 shadow-xl">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation sidebar"
            className="p-1.5 -ml-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] lg:hidden"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-sm sm:text-base font-semibold text-white leading-tight">
              3D CampusVault Hub
            </h1>
            <p className="text-[11px] text-slate-400">
              Drag to orbit · Scroll to zoom · Click any 3D beacon or study folio
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenMobilePeers}
          aria-label="Open online seniors and peers panel"
          className="pointer-events-auto p-2.5 rounded-xl bg-[#0D1322]/95 border border-white/10 text-slate-300 hover:text-white xl:hidden shadow-xl"
        >
          <Users className="w-4 h-4" />
        </button>
      </header>

      {/* Collapsible Bottom Control Dock (Zero Center Occlusion, Solid High-Contrast Surface) */}
      <div className="pointer-events-none fixed lg:absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(860px,94%)] flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? 'Show 3D controls' : 'Hide 3D controls'}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0D1322]/95 hover:bg-[#131B2E] border border-white/12 text-xs font-medium text-slate-300 hover:text-white shadow-lg transition-colors"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-indigo-400" />
              <span>Show 3D Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-indigo-400" />
              <span>Hide Controls (H)</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full rounded-2xl bg-[#0D1322]/95 border border-white/12 p-3.5 sm:p-4 shadow-2xl space-y-3">
            {/* Top Row: Selected 3D Node Context + Direct Action */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 pb-3 border-b border-white/[0.07]">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div
                  className="w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${selectedNode.accent}22` }}
                >
                  {selectedNode.kind === 'channel' ? (
                    <Hash className="w-4 h-4 text-indigo-300" />
                  ) : selectedNode.kind === 'material' ? (
                    <BookOpen className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <Compass className="w-4 h-4 text-indigo-300" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-semibold text-white truncate">
                    {selectedNode.title}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">{selectedNode.subtitle}</p>
                </div>
              </div>

              {selectedNode.kind === 'channel' && selectedNode.channelId && (
                <button
                  type="button"
                  onClick={() => onOpenChannel(selectedNode.channelId!)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white transition-colors shrink-0"
                >
                  <span>Enter Channel</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}

              {selectedNode.kind === 'material' && selectedNode.material && (
                <button
                  type="button"
                  onClick={() => onOpenMaterial(selectedNode.material!)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-slate-950 transition-colors shrink-0"
                >
                  <span>Open in Exchange</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}

              {selectedNode.kind === 'core' && channels[0] && (
                <button
                  type="button"
                  onClick={() => onOpenChannel(channels[0].id)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-200 transition-colors shrink-0"
                >
                  <span>Jump to {channels[0].name}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Bottom Row: Camera Presets + Exploded View Slider + Motion Toggle */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Camera View Buttons */}
              <div
                className="flex items-center gap-1.5 flex-wrap"
                role="group"
                aria-label="3D camera viewpoints"
              >
                {(Object.keys(VAULT3D_CAMERA_PRESETS) as Vault3DCameraPresetId[]).map((key) => {
                  const preset = VAULT3D_CAMERA_PRESETS[key];
                  const isActive = activePreset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => triggerCameraPreset(key)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-indigo-500/20 border-indigo-400/50 text-white'
                          : 'bg-[#111827] border-white/[0.08] text-slate-400 hover:text-white hover:border-white/20'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Exploded View Slider + Spin Control */}
              <div className="flex items-center gap-2.5 shrink-0">
                <label
                  htmlFor="cv-vault3d-explode"
                  className="flex items-center gap-2 text-xs text-slate-300 shrink-0"
                >
                  <Layers className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Explode</span>
                  <input
                    id="cv-vault3d-explode"
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(explodeFactor * 100)}
                    onChange={(e) => setExplodeFactor(Number(e.target.value) / 100)}
                    className="w-20 accent-indigo-500 cursor-pointer"
                  />
                  <span className="font-mono text-[11px] text-slate-400 w-8 tabular-nums text-right">
                    {Math.round(explodeFactor * 100)}%
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setAutoSpin((s) => !s)}
                  aria-label={autoSpin ? 'Pause 3D orbital motion' : 'Resume 3D orbital motion'}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#111827] hover:bg-white/[0.08] border border-white/10 text-xs text-slate-200 transition-colors shrink-0"
                >
                  {autoSpin ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{autoSpin ? 'Pause' : 'Orbit'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setExplodeFactor(0);
                    triggerCameraPreset('overview');
                  }}
                  aria-label="Reset 3D camera and view"
                  title="Reset view"
                  className="p-1.5 rounded-xl bg-[#111827] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-white transition-colors shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
