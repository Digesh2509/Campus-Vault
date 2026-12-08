import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  computeCursorWaveTarget,
  computeWaveCameraParallax,
  dampScalar,
  getWavePaletteForView,
  type WaveThemeId,
} from '../utils/waveFieldMath';

interface InteractiveWaveBackdropProps {
  theme: WaveThemeId;
  paused?: boolean;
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

const WAVE_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uAmplitude;
  uniform vec2 uMouseWorld;
  uniform float uMouseEnergy;
  uniform vec2 uClickWorld;
  uniform float uClickAge;

  varying float vElevation;
  varying float vCursorGlow;
  varying float vEdgeFade;
  varying vec2 vWorldXZ;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vec2 p = worldPosition.xz;

    // Multi-octave organic 3D swells
    float wave1 = sin(p.x * 0.36 + uTime * 0.95) * cos(p.y * 0.32 + uTime * 0.72) * 0.72;
    float wave2 = sin((p.x * 0.58 - p.y * 0.44) + uTime * 1.25) * 0.34;
    float wave3 = cos((p.x * 0.22 + p.y * 0.62) - uTime * 0.65) * 0.28;

    // Smooth cursor-tracking 3D lift + concentric ripples
    float cursorDist = length(p - uMouseWorld);
    float cursorLift = exp(-cursorDist * cursorDist * 0.048) * 1.45 * uMouseEnergy;
    float cursorRipple =
      sin(cursorDist * 1.65 - uTime * 4.4) *
      exp(-cursorDist * 0.22) *
      0.34 *
      uMouseEnergy;

    // Expanding shockwave ring on click anywhere in the viewport
    float clickDist = length(p - uClickWorld);
    float ringRadius = uClickAge * 9.5;
    float ringBand = exp(-pow(clickDist - ringRadius, 2.0) * 0.45);
    float ringDecay = exp(-uClickAge * 1.45) * step(0.001, uClickAge);
    float clickWave = sin((clickDist - ringRadius) * 2.8) * ringBand * ringDecay * 0.85;

    float elevation = (wave1 + wave2 + wave3) * uAmplitude + cursorLift + cursorRipple + clickWave;
    worldPosition.y += elevation;

    vElevation = elevation;
    vCursorGlow = clamp(exp(-cursorDist * cursorDist * 0.042) * uMouseEnergy + ringBand * ringDecay * 0.8, 0.0, 1.4);
    vWorldXZ = p;

    // Soft radial horizon fade so the wave ocean blends seamlessly into #0B0F19
    float radial = length(vec2(p.x / 18.5, (p.y + 1.5) / 13.5));
    vEdgeFade = 1.0 - smoothstep(0.55, 1.15, radial);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const WAVE_SURFACE_FRAGMENT_SHADER = `
  uniform vec3 uDeepColor;
  uniform vec3 uCrestColor;
  uniform vec3 uAccentColor;

  varying float vElevation;
  varying float vCursorGlow;
  varying float vEdgeFade;

  void main() {
    float crestMix = smoothstep(-0.75, 1.25, vElevation);
    vec3 col = mix(uDeepColor, uCrestColor, crestMix * 0.72);
    col = mix(col, uAccentColor, clamp(vCursorGlow * 0.65, 0.0, 0.85));

    float alpha = (0.18 + crestMix * 0.24 + vCursorGlow * 0.16) * vEdgeFade;
    gl_FragColor = vec4(col, alpha);
  }
`;

const WAVE_WIRE_FRAGMENT_SHADER = `
  uniform vec3 uWireColor;
  uniform vec3 uAccentColor;
  uniform float uWireOpacity;

  varying float vElevation;
  varying float vCursorGlow;
  varying float vEdgeFade;

  void main() {
    float crestBoost = smoothstep(-0.4, 1.1, vElevation);
    vec3 col = mix(uWireColor, uAccentColor, clamp(crestBoost * 0.45 + vCursorGlow * 0.65, 0.0, 1.0));
    float alpha = (uWireOpacity * 0.55 + crestBoost * uWireOpacity + vCursorGlow * 0.34) * vEdgeFade;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
  }
`;

const CREST_POINTS_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uAmplitude;
  uniform vec2 uMouseWorld;
  uniform float uMouseEnergy;
  uniform float uPixelRatio;

  varying float vGlow;
  varying float vFade;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vec2 p = worldPosition.xz;

    float wave1 = sin(p.x * 0.36 + uTime * 0.95) * cos(p.y * 0.32 + uTime * 0.72) * 0.72;
    float wave2 = sin((p.x * 0.58 - p.y * 0.44) + uTime * 1.25) * 0.34;
    float cursorDist = length(p - uMouseWorld);
    float cursorLift = exp(-cursorDist * cursorDist * 0.048) * 1.45 * uMouseEnergy;

    worldPosition.y += (wave1 + wave2) * uAmplitude + cursorLift + 0.18;

    vGlow = clamp(exp(-cursorDist * cursorDist * 0.05) * uMouseEnergy, 0.0, 1.0);
    float radial = length(vec2(p.x / 18.0, (p.y + 1.5) / 13.0));
    vFade = 1.0 - smoothstep(0.55, 1.12, radial);

    vec4 mvPos = viewMatrix * worldPosition;
    gl_PointSize = clamp((16.0 + vGlow * 18.0) * uPixelRatio / max(1.5, -mvPos.z), 1.8, 6.5);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CREST_POINTS_FRAGMENT_SHADER = `
  uniform vec3 uCrestColor;
  uniform vec3 uAccentColor;

  varying float vGlow;
  varying float vFade;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.08, d);
    vec3 col = mix(uCrestColor, uAccentColor, 0.45 + vGlow * 0.55);
    gl_FragColor = vec4(col, soft * (0.38 + vGlow * 0.48) * vFade);
  }
`;

// Reusable scratch colors outside the render loop (zero GC)
const _targetDeep = new THREE.Color();
const _targetCrest = new THREE.Color();
const _targetAccent = new THREE.Color();
const _targetWire = new THREE.Color();

export const InteractiveWaveBackdrop: React.FC<InteractiveWaveBackdropProps> = ({
  theme,
  paused = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  const themeRef = useRef<WaveThemeId>(theme);
  themeRef.current = theme;

  const pausedRef = useRef<boolean>(paused);
  pausedRef.current = paused;

  const resumeCallbackRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!paused) {
      resumeCallbackRef.current?.();
    }
  }, [paused]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(window.innerWidth, 320);
    const height = Math.max(window.innerHeight, 320);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    renderer.setSize(width, height);
    renderer.setPixelRatio(pixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x0b0f19, 1);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0b0f19, 0.036);

    const baseCameraPos = { x: 0, y: 5.4, z: 12.6 };
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 80);
    camera.position.set(baseCameraPos.x, baseCameraPos.y, baseCameraPos.z);
    camera.lookAt(0, -0.6, -2.5);

    const initialPalette = getWavePaletteForView(themeRef.current);

    const sharedUniforms = {
      uTime: { value: 0 },
      uAmplitude: { value: initialPalette.amplitude },
      uMouseWorld: { value: new THREE.Vector2(0, 0) },
      uMouseEnergy: { value: 0.65 },
      uClickWorld: { value: new THREE.Vector2(0, 0) },
      uClickAge: { value: 0 },
      uDeepColor: { value: new THREE.Color(initialPalette.deepColor) },
      uCrestColor: { value: new THREE.Color(initialPalette.crestColor) },
      uAccentColor: { value: new THREE.Color(initialPalette.accentColor) },
      uWireColor: { value: new THREE.Color(initialPalette.wireColor) },
      uWireOpacity: { value: initialPalette.wireOpacity },
      uPixelRatio: { value: pixelRatio },
    };

    // Wave plane geometry shared between sculpted surface & glowing wireframe mesh
    const waveGeo = new THREE.PlaneGeometry(36, 26, 72, 52);
    waveGeo.rotateX(-Math.PI * 0.5);

    const surfaceMat = new THREE.ShaderMaterial({
      uniforms: sharedUniforms,
      vertexShader: WAVE_VERTEX_SHADER,
      fragmentShader: WAVE_SURFACE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const surfaceMesh = new THREE.Mesh(waveGeo, surfaceMat);
    surfaceMesh.position.set(0, -1.65, -2.2);
    scene.add(surfaceMesh);

    const wireMat = new THREE.ShaderMaterial({
      uniforms: sharedUniforms,
      vertexShader: WAVE_VERTEX_SHADER,
      fragmentShader: WAVE_WIRE_FRAGMENT_SHADER,
      wireframe: true,
      transparent: true,
      depthWrite: false,
    });
    const wireMesh = new THREE.Mesh(waveGeo, wireMat);
    wireMesh.position.set(0, -1.61, -2.2);
    scene.add(wireMesh);

    // Floating crest lattice particles riding the 3D wave surface (1 draw call)
    const ptCols = 24;
    const ptRows = 16;
    const ptPositions = new Float32Array(ptCols * ptRows * 3);
    let ptr = 0;
    for (let r = 0; r < ptRows; r++) {
      for (let c = 0; c < ptCols; c++) {
        const x = ((c / (ptCols - 1)) - 0.5) * 32;
        const z = ((r / (ptRows - 1)) - 0.5) * 22;
        ptPositions[ptr++] = x;
        ptPositions[ptr++] = 0;
        ptPositions[ptr++] = z;
      }
    }
    const pointsGeo = new THREE.BufferGeometry();
    pointsGeo.setAttribute('position', new THREE.BufferAttribute(ptPositions, 3));
    const pointsMat = new THREE.ShaderMaterial({
      uniforms: sharedUniforms,
      vertexShader: CREST_POINTS_VERTEX_SHADER,
      fragmentShader: CREST_POINTS_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pointsMesh = new THREE.Points(pointsGeo, pointsMat);
    pointsMesh.position.set(0, -1.58, -2.2);
    scene.add(pointsMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Cursor & click tracking across the entire viewport
    const pointerTarget = { normX: 0, normY: 0, worldX: 0, worldZ: -1.5, activeEnergy: 0.72 };
    const pointerSmooth = { normX: 0, normY: 0, worldX: 0, worldZ: -1.5, energy: 0.72 };
    let clickAge = 0;

    const onPointerMove = (e: PointerEvent) => {
      const mapped = computeCursorWaveTarget(
        e.clientX,
        e.clientY,
        window.innerWidth,
        window.innerHeight,
        14,
        9.5
      );
      pointerTarget.normX = mapped.normX;
      pointerTarget.normY = mapped.normY;
      pointerTarget.worldX = mapped.worldX;
      pointerTarget.worldZ = mapped.worldZ - 2.2;
      pointerTarget.activeEnergy = 1.25;
    };

    const onPointerDown = (e: PointerEvent) => {
      const mapped = computeCursorWaveTarget(
        e.clientX,
        e.clientY,
        window.innerWidth,
        window.innerHeight,
        14,
        9.5
      );
      sharedUniforms.uClickWorld.value.set(mapped.worldX, mapped.worldZ - 2.2);
      clickAge = 0.01;
      pointerTarget.activeEnergy = 1.35;
    };

    const onPointerLeave = () => {
      pointerTarget.normX = 0;
      pointerTarget.normY = 0;
      pointerTarget.activeEnergy = 0.65;
    };

    const onResize = () => {
      const w = Math.max(window.innerWidth, 320);
      const h = Math.max(window.innerHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    window.addEventListener('resize', onResize);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let disposed = false;
    let running = false;
    let frameId = 0;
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
            frameId = window.setTimeout(cb, 85);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 110);
      }
    }

    const tick = () => {
      if (disposed) return;
      if (pausedRef.current || document.hidden) {
        running = false;
        return;
      }
      running = true;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      elapsed += dt * (prefersReducedMotion ? 0.25 : 1.0);
      sharedUniforms.uTime.value = elapsed;

      // Smoothly damp cursor world position & wave energy
      pointerSmooth.normX = dampScalar(pointerSmooth.normX, pointerTarget.normX, 5.5, dt);
      pointerSmooth.normY = dampScalar(pointerSmooth.normY, pointerTarget.normY, 5.5, dt);
      pointerSmooth.worldX = dampScalar(pointerSmooth.worldX, pointerTarget.worldX, 6.5, dt);
      pointerSmooth.worldZ = dampScalar(pointerSmooth.worldZ, pointerTarget.worldZ, 6.5, dt);
      pointerTarget.activeEnergy = dampScalar(pointerTarget.activeEnergy, 0.72, 1.4, dt);
      pointerSmooth.energy = dampScalar(pointerSmooth.energy, pointerTarget.activeEnergy, 6.0, dt);

      sharedUniforms.uMouseWorld.value.set(pointerSmooth.worldX, pointerSmooth.worldZ);
      sharedUniforms.uMouseEnergy.value = pointerSmooth.energy;

      if (clickAge > 0) {
        clickAge += dt;
        if (clickAge > 3.2) clickAge = 0;
      }
      sharedUniforms.uClickAge.value = clickAge;

      // Smoothly morph palette colors when navigating between Onboarding, Chat, and Materials
      const palette = getWavePaletteForView(themeRef.current);
      const colorStep = 1 - Math.exp(-3.5 * dt);
      _targetDeep.set(palette.deepColor);
      _targetCrest.set(palette.crestColor);
      _targetAccent.set(palette.accentColor);
      _targetWire.set(palette.wireColor);

      sharedUniforms.uDeepColor.value.lerp(_targetDeep, colorStep);
      sharedUniforms.uCrestColor.value.lerp(_targetCrest, colorStep);
      sharedUniforms.uAccentColor.value.lerp(_targetAccent, colorStep);
      sharedUniforms.uWireColor.value.lerp(_targetWire, colorStep);
      sharedUniforms.uWireOpacity.value = dampScalar(
        sharedUniforms.uWireOpacity.value,
        palette.wireOpacity,
        4.0,
        dt
      );
      sharedUniforms.uAmplitude.value = dampScalar(
        sharedUniforms.uAmplitude.value,
        palette.amplitude,
        4.0,
        dt
      );

      // Smooth camera parallax responding to cursor position
      const camTarget = computeWaveCameraParallax(
        pointerSmooth.normX,
        pointerSmooth.normY,
        baseCameraPos
      );
      camera.position.x = dampScalar(camera.position.x, camTarget.x, 4.5, dt);
      camera.position.y = dampScalar(camera.position.y, camTarget.y, 4.5, dt);
      camera.position.z = dampScalar(camera.position.z, camTarget.z, 4.5, dt);
      camera.lookAt(pointerSmooth.normX * 0.9, -0.7 + pointerSmooth.normY * 0.35, -2.5);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const resumeLoop = () => {
      if (disposed || running || pausedRef.current || document.hidden) return;
      lastTime = performance.now();
      tick();
    };
    resumeCallbackRef.current = resumeLoop;

    const onVisibility = () => {
      if (!document.hidden) resumeLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Draw initial frame immediately if unpaused
    if (!pausedRef.current) {
      renderer.render(scene, camera);
      setReady(true);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    } else {
      setReady(true);
    }

    return () => {
      disposed = true;
      resumeCallbackRef.current = null;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);

      waveGeo.dispose();
      surfaceMat.dispose();
      wireMat.dispose();
      pointsGeo.dispose();
      pointsMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      data-testid="interactive-3d-waves"
      data-wave-ready={ready ? 'true' : 'false'}
      data-wave-theme={theme}
      className={`fixed inset-0 z-0 pointer-events-none transition-opacity duration-300 ${
        paused ? 'opacity-0' : 'opacity-100'
      }`}
    />
  );
};
