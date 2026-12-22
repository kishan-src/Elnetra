import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { RUNWAY_LOOKS } from '../data/catalog';

interface AtelierSceneProps {
  activeLookIndex: number;
  onSelectLook: (lookIndex: number) => void;
  onOpenLookbook: () => void;
}

type CameraPreset = 'runway' | 'detail' | 'aerial';
type LightingMood = 'daylight' | 'twilight' | 'gallery';

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  runway: { pos: [4.6, 2.25, 7.2], target: [-0.25, 1.3, -2.0] },
  detail: { pos: [2.0, 1.6, 3.2], target: [0.0, 1.25, 0.2] },
  aerial: { pos: [8.4, 5.8, 7.8], target: [-0.4, 0.9, -2.2] },
};

const LIGHTING_MOODS: Record<
  LightingMood,
  { bg: number; keyColor: number; keyInt: number; hemiSky: number; hemiGround: number; hemiInt: number; fogDensity: number }
> = {
  daylight: { bg: 0xe6edf4, keyColor: 0xfff1de, keyInt: 1.45, hemiSky: 0xd0dfee, hemiGround: 0x9aa6b4, hemiInt: 0.58, fogDensity: 0.032 },
  twilight: { bg: 0xcbd5e2, keyColor: 0xffd5b0, keyInt: 1.6, hemiSky: 0x8ea4bf, hemiGround: 0x4f5a69, hemiInt: 0.52, fogDensity: 0.042 },
  gallery: { bg: 0xedeff2, keyColor: 0xffffff, keyInt: 1.55, hemiSky: 0xe4e9f0, hemiGround: 0xb5bcc4, hemiInt: 0.62, fogDensity: 0.022 },
};

const COUTURE_PALETTES: Array<[string, string]> = [
  ['#d9aca6', '#a87d76'],
  ['#8da493', '#c2a266'],
  ['#c9b194', '#8e7459'],
  ['#dfbab0', '#9f8f88'],
  ['#8ca7c0', '#d8d4cc'],
  ['#dbd4c8', '#a89f92'],
];

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function createStoneTextures(): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d4d8dd';
  ctx.fillRect(0, 0, size, size);

  // Subtle veined limestone grain
  for (let i = 0; i < 480; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 10 + Math.random() * 44;
    const h = 1 + Math.random() * 3;
    const shade = 195 + Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgba(${shade},${shade},${shade + 2},0.22)`;
    ctx.fillRect(x, y, w, h);
  }
  ctx.strokeStyle = 'rgba(120,128,140,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, size, size);

  const bumpMap = new THREE.CanvasTexture(canvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 12);

  const roughnessMap = new THREE.CanvasTexture(canvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 12);

  return { bumpMap, roughnessMap };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(55,68,85,0.42)');
  grad.addColorStop(0.55, 'rgba(55,68,85,0.16)');
  grad.addColorStop(1, 'rgba(55,68,85,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDressForm(
  lookIndex: number,
  primaryHex: string,
  accentHex: string,
  brassMat: THREE.MeshStandardMaterial,
  darkSteelMat: THREE.MeshStandardMaterial,
  shadowTex: THREE.CanvasTexture
): THREE.Group {
  const group = new THREE.Group();
  group.name = `LookForm_${RUNWAY_LOOKS[lookIndex].number}`;

  // 1. Cast-brass circular base (bottom-center flush at y=0)
  const baseGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.06, 28);
  const baseMesh = new THREE.Mesh(baseGeo, brassMat);
  baseMesh.position.y = 0.03;
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // 2. Vertical brushed stem
  const stemGeo = new THREE.CylinderGeometry(0.025, 0.032, 0.88, 16);
  const stemMesh = new THREE.Mesh(stemGeo, darkSteelMat);
  stemMesh.position.y = 0.47;
  group.add(stemMesh);

  // 3. Sculpted draped gown/skirt via LatheGeometry (varied slightly by look index)
  const skirtFlare = 0.32 + (lookIndex % 3) * 0.085;
  const skirtPts = [
    new THREE.Vector2(skirtFlare, 0),
    new THREE.Vector2(skirtFlare * 0.92, 0.25),
    new THREE.Vector2(skirtFlare * 0.68, 0.62),
    new THREE.Vector2(0.18, 0.96),
    new THREE.Vector2(0.145, 1.04),
  ];
  const skirtGeo = new THREE.LatheGeometry(skirtPts, 32);
  const fabricMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryHex),
    roughness: lookIndex === 2 ? 0.38 : 0.78,
    metalness: lookIndex === 2 ? 0.14 : 0.04,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, fabricMat);
  skirtMesh.position.y = 0.14;
  skirtMesh.castShadow = true;
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);

  // 4. Sculpted waist belt / sash ring
  const beltGeo = new THREE.TorusGeometry(0.165, 0.024, 12, 28);
  const beltMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    roughness: lookIndex === 1 ? 0.22 : 0.62,
    metalness: lookIndex === 1 ? 0.88 : 0.12,
  });
  const beltMesh = new THREE.Mesh(beltGeo, beltMat);
  beltMesh.rotation.x = Math.PI / 2;
  beltMesh.position.y = 1.15;
  group.add(beltMesh);

  // 5. Contoured couture bodice via LatheGeometry
  const bodicePts = [
    new THREE.Vector2(0.145, 0),
    new THREE.Vector2(0.195, 0.18),
    new THREE.Vector2(0.215, 0.36),
    new THREE.Vector2(0.155, 0.48),
    new THREE.Vector2(0.068, 0.56),
  ];
  const bodiceGeo = new THREE.LatheGeometry(bodicePts, 28);
  const bodiceMesh = new THREE.Mesh(bodiceGeo, fabricMat);
  bodiceMesh.position.y = 1.15;
  bodiceMesh.castShadow = true;
  group.add(bodiceMesh);

  // 6. Draped architectural shoulder cape / collar
  const capeGeo = new THREE.TorusGeometry(0.155, 0.032, 12, 28);
  const capeMesh = new THREE.Mesh(capeGeo, beltMat);
  capeMesh.position.set(0, 1.62, 0);
  capeMesh.rotation.x = Math.PI / 2;
  capeMesh.scale.set(1.18, 0.88, 1.0);
  group.add(capeMesh);

  // 7. Brushed brass finial head cap
  const neckGeo = new THREE.CylinderGeometry(0.042, 0.058, 0.12, 16);
  const neckMesh = new THREE.Mesh(neckGeo, brassMat);
  neckMesh.position.y = 1.76;
  group.add(neckMesh);

  const finialGeo = new THREE.SphereGeometry(0.064, 20, 16);
  const finialMesh = new THREE.Mesh(finialGeo, brassMat);
  finialMesh.position.y = 1.85;
  finialMesh.scale.set(1, 1.25, 1);
  group.add(finialMesh);

  // 8. Soft radial contact shadow grounded just above plinth top
  const shadowGeo = new THREE.CircleGeometry(0.58, 28);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.008;
  group.add(shadowMesh);

  return group;
}

function createRunwayArch(
  plasterMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial
): THREE.Group {
  const arch = new THREE.Group();

  const plinthGeo = new THREE.BoxGeometry(0.76, 0.35, 0.76);
  const colGeo = new THREE.CylinderGeometry(0.21, 0.24, 4.4, 20);
  const beamGeo = new THREE.BoxGeometry(9.6, 0.26, 0.56);
  const rodGeo = new THREE.CylinderGeometry(0.022, 0.022, 9.0, 12);

  [-4.5, 4.5].forEach((x) => {
    const plinth = new THREE.Mesh(plinthGeo, plasterMat);
    plinth.position.set(x, 0.175, 0);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    arch.add(plinth);

    const col = new THREE.Mesh(colGeo, plasterMat);
    col.position.set(x, 2.55, 0);
    col.receiveShadow = true;
    col.castShadow = true;
    arch.add(col);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.026, 10, 20), brassMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(x, 4.65, 0);
    arch.add(collar);
  });

  // Curved inner arch via Torus half-ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.16, 14, 44, Math.PI), plasterMat);
  ring.position.set(0, 4.68, 0);
  arch.add(ring);

  // Horizontal cornice tie beam
  const beam = new THREE.Mesh(beamGeo, plasterMat);
  beam.position.set(0, 4.92, 0);
  arch.add(beam);

  // Brushed brass tension rod
  const rod = new THREE.Mesh(rodGeo, brassMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, 4.68, 0);
  arch.add(rod);

  return arch;
}

export function AtelierScene({ activeLookIndex, onSelectLook, onOpenLookbook }: AtelierSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<CameraPreset>('runway');
  const [mood, setMood] = useState<LightingMood>('daylight');
  const [hudOpen, setHudOpen] = useState(true);

  const controlsRef = useRef<{
    setLook: (idx: number) => void;
    setPreset: (p: CameraPreset) => void;
    setMood: (m: LightingMood) => void;
  } | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 1280, mount.clientHeight || 720);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(LIGHTING_MOODS.daylight.bg);
    scene.fog = new THREE.FogExp2(LIGHTING_MOODS.daylight.bg, LIGHTING_MOODS.daylight.fogDensity);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      36,
      (mount.clientWidth || 1280) / (mount.clientHeight || 720),
      0.1,
      80
    );
    camera.position.set(...CAMERA_PRESETS.runway.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.runway.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 2.6;
    controls.maxDistance = 18;
    controls.update();

    // Lighting rig: warm directional key + cool Hemisphere fill + subtle rim
    const hemi = new THREE.HemisphereLight(
      LIGHTING_MOODS.daylight.hemiSky,
      LIGHTING_MOODS.daylight.hemiGround,
      LIGHTING_MOODS.daylight.hemiInt
    );
    scene.add(hemi);

    const key = new THREE.DirectionalLight(
      LIGHTING_MOODS.daylight.keyColor,
      LIGHTING_MOODS.daylight.keyInt
    );
    key.position.set(7.5, 11, 6.5);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -10;
    key.shadow.camera.right = 10;
    key.shadow.camera.top = 10;
    key.shadow.camera.bottom = -10;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 32;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xd9e9ff, 0.9);
    rim.position.set(-7, 5.5, -9);
    scene.add(rim);

    // Procedural materials
    const { bumpMap, roughnessMap } = createStoneTextures();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    bumpMap.anisotropy = maxAniso;
    roughnessMap.anisotropy = maxAniso;

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      roughness: 0.78,
      metalness: 0.05,
      bumpMap,
      bumpScale: 0.014,
      roughnessMap,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0xf0f2f5,
      roughness: 0.45,
      metalness: 0.05,
      bumpMap,
      bumpScale: 0.008,
    });
    const plasterMat = new THREE.MeshStandardMaterial({
      color: 0xdfe4ea,
      roughness: 0.9,
      metalness: 0.02,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc2a878,
      roughness: 0.24,
      metalness: 0.92,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x262b33,
      roughness: 0.35,
      metalness: 0.85,
    });
    const lightPanelMat = new THREE.MeshBasicMaterial({ color: 0xfffaf2 });

    // Ground plane
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), floorMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    scene.add(ground);

    // Elevated central runway plinth with brass rails
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 18.5), plinthMat);
    plinth.position.set(0, 0.08, -2.2);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    scene.add(plinth);

    [-1.31, 1.31].forEach((x) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 18.5), brassMat);
      rail.position.set(x, 0.165, -2.2);
      scene.add(rail);
    });

    // Architectural runway arches & overhead softboxes
    for (let i = 0; i < 4; i++) {
      const arch = createRunwayArch(plasterMat, brassMat);
      arch.position.set(0, 0, 2.2 - i * 4.4);
      scene.add(arch);

      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.06, 0.72), lightPanelMat);
      panel.position.set(0, 4.55, 2.2 - i * 4.4);
      scene.add(panel);
    }

    // Six composite haute-couture dress forms along the runway line
    const shadowTex = createContactShadowTexture();
    const forms: THREE.Group[] = RUNWAY_LOOKS.map((_look, i) => {
      const [primary, accent] = COUTURE_PALETTES[i] ?? ['#d9aca6', '#a87d76'];
      const form = createDressForm(
        i,
        primary,
        accent,
        brassMat,
        darkSteelMat,
        shadowTex
      );
      scene.add(form);
      return form;
    });

    let currentLook = activeLookIndex;
    let lookPos = activeLookIndex;
    let transitionActive = false;
    let camTransition = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    function layoutForms(pos: number) {
      const n = forms.length;
      for (let i = 0; i < n; i++) {
        let d = ((i - pos) % n + n) % n;
        if (d > n - 1) d -= n;
        // Front look sits at z=0.4 on center plinth; receding line drifts left & back
        const z = 0.4 - d * 2.15;
        const x = -Math.sin(d * 0.14) * 0.55;
        const scale = THREE.MathUtils.clamp(1.06 - d * 0.055, 0.72, 1.12);
        forms[i].position.set(x, 0.16, z);
        forms[i].scale.setScalar(scale);
        forms[i].rotation.y = Math.sin(pos * 0.5 + i) * 0.12 - d * 0.06;
        forms[i].visible = d > -0.85 && d < 5.05;
      }
    }

    layoutForms(lookPos);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const dt = 0.016;

        if (transitionActive) {
          if (isSoftwareGl) {
            lookPos = currentLook;
            transitionActive = false;
          } else {
            lookPos = THREE.MathUtils.damp(lookPos, currentLook, 6.2, dt);
            if (Math.abs(lookPos - currentLook) < 0.004) {
              lookPos = currentLook;
              transitionActive = false;
            }
          }
          layoutForms(lookPos);
        }

        if (camTransition) {
          if (isSoftwareGl) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            camTransition = false;
          } else {
            camera.position.lerp(_targetPos, 1 - Math.exp(-5.5 * dt));
            controls.target.lerp(_targetLook, 1 - Math.exp(-5.5 * dt));
            if (camera.position.distanceTo(_targetPos) < 0.02) {
              camera.position.copy(_targetPos);
              controls.target.copy(_targetLook);
              camTransition = false;
            }
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || transitionActive || camTransition)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', () => {
      requestRender();
    });
    controls.addEventListener('start', () => {
      camTransition = false;
    });

    controlsRef.current = {
      setLook: (idx: number) => {
        currentLook = idx;
        transitionActive = true;
        requestRender();
      },
      setPreset: (p: CameraPreset) => {
        const cfg = CAMERA_PRESETS[p];
        _targetPos.set(...cfg.pos);
        _targetLook.set(...cfg.target);
        camTransition = true;
        requestRender();
      },
      setMood: (m: LightingMood) => {
        const cfg = LIGHTING_MOODS[m];
        scene.background = new THREE.Color(cfg.bg);
        scene.fog = new THREE.FogExp2(cfg.bg, cfg.fogDensity);
        key.color.setHex(cfg.keyColor);
        key.intensity = cfg.keyInt;
        hemi.color.setHex(cfg.hemiSky);
        hemi.groundColor.setHex(cfg.hemiGround);
        hemi.intensity = cfg.hemiInt;
        requestRender();
      },
    };

    const onResize = () => {
      if (!mount || disposed) return;
      const w = mount.clientWidth || 1280;
      const h = mount.clientHeight || 720;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      envTex.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
      shadowTex.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      controlsRef.current = null;
    };
  }, []);

  useEffect(() => {
    controlsRef.current?.setLook(activeLookIndex);
  }, [activeLookIndex]);

  useEffect(() => {
    controlsRef.current?.setPreset(preset);
  }, [preset]);

  useEffect(() => {
    controlsRef.current?.setMood(mood);
  }, [mood]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        setHudOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const look = RUNWAY_LOOKS[activeLookIndex] ?? RUNWAY_LOOKS[0];

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#eef3f8]">
      {/* Isolated WebGL mount container */}
      <div
        ref={mountRef}
        data-testid="atelier-canvas"
        data-look={look.number}
        data-lighting={mood}
        className="absolute inset-0 h-full w-full"
      />

      {/* Minimal top-left editorial overlay (no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute left-6 top-6 max-w-sm bg-white/92 border border-[#e6ebf0] px-5 py-4">
        <p className="wide text-[10px] tracking-[0.16em] text-[#737b86]">The Maison · 3D Salon</p>
        <h2 className="wide mt-1.5 text-base tracking-[0.14em] text-[#16191f]">
          Look {look.number}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[#737b86]">{look.note}</p>
        <button
          type="button"
          onClick={onOpenLookbook}
          className="pointer-events-auto wide mt-3 inline-block border-b border-[#16191f] pb-0.5 text-[10px] tracking-[0.14em] text-[#16191f]"
        >
          Open Media Studio
        </button>
      </div>

      {/* Collapsible bottom control dock (solid/rgba surface, zero backdrop-filter) */}
      <div
        className="absolute bottom-5 left-1/2 flex flex-col items-center max-w-[96vw] transition-transform duration-300"
        style={{ transform: hudOpen ? 'translate(-50%, 0)' : 'translate(-50%, calc(100% - 32px))' }}
      >
        <button
          type="button"
          onClick={() => setHudOpen((v) => !v)}
          aria-expanded={hudOpen}
          className="wide flex items-center gap-1.5 whitespace-nowrap bg-white/95 border border-b-0 border-[#e6ebf0] px-4 py-1.5 text-[10px] tracking-[0.14em] text-[#16191f]"
        >
          {hudOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          {hudOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        <div className="flex flex-wrap lg:flex-nowrap items-center justify-center gap-x-5 gap-y-2.5 bg-white/95 border border-[#e6ebf0] px-5 py-2.5 shadow-sm">
          {/* Looks */}
          <div className="flex items-center gap-1 whitespace-nowrap">
            <span className="wide mr-1 text-[9.5px] tracking-[0.12em] text-[#737b86]">Look</span>
            {RUNWAY_LOOKS.map((l) => (
              <button
                key={l.number}
                type="button"
                onClick={() => onSelectLook(l.index)}
                className={`wide px-2.5 py-1 text-[10px] tracking-[0.1em] transition-colors ${
                  activeLookIndex === l.index
                    ? 'bg-[#16191f] text-white'
                    : 'text-[#737b86] hover:text-[#16191f] hover:bg-[#f1f5fa]'
                }`}
              >
                {l.number}
              </button>
            ))}
          </div>

          <div className="hidden lg:block h-4 w-px bg-[#e6ebf0]" />

          {/* Camera presets */}
          <div className="flex items-center gap-1 whitespace-nowrap">
            <span className="wide mr-1 text-[9.5px] tracking-[0.12em] text-[#737b86]">View</span>
            {(['runway', 'detail', 'aerial'] as CameraPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPreset(p)}
                className={`wide px-2.5 py-1 text-[10px] tracking-[0.1em] transition-colors ${
                  preset === p
                    ? 'bg-[#16191f] text-white'
                    : 'text-[#737b86] hover:text-[#16191f] hover:bg-[#f1f5fa]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="hidden lg:block h-4 w-px bg-[#e6ebf0]" />

          {/* Lighting mood */}
          <div className="flex items-center gap-1 whitespace-nowrap">
            <span className="wide mr-1 text-[9.5px] tracking-[0.12em] text-[#737b86]">Light</span>
            {(['daylight', 'twilight', 'gallery'] as LightingMood[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMood(m)}
                className={`wide px-2.5 py-1 text-[10px] tracking-[0.1em] transition-colors ${
                  mood === m
                    ? 'bg-[#16191f] text-white'
                    : 'text-[#737b86] hover:text-[#16191f] hover:bg-[#f1f5fa]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
