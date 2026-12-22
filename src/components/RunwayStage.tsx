import { useEffect, useRef, useState } from 'react';
import { Footprints, Pause, Play, PersonStanding, Volume2, VolumeX } from 'lucide-react';
import {
  CATALOG_ITEMS,
  FIRST_LOOK,
  MODELS_SHEET,
  MODEL_SHEET_H,
  MODEL_SHEET_W,
  MODEL_Y0,
  MODEL_Y1,
  PIECES_SHEET,
  PIECE_SHEET_H,
  PIECE_SHEET_W,
  RUNWAY_LOOKS,
} from '../data/catalog';
import {
  clamp,
  computeCardOffset,
  computeModelTransform,
  computeParallaxOffset,
  stepEase,
  stepParallax,
  wrap,
} from '../lib/runwayMath';
import { computePassCue, type SpatialDragAudioInput } from '../lib/audioMath';
import { LIGHTING_MOODS, type LightingMoodId } from '../lib/lightingMoods';
import {
  computeStancePose,
  DEFAULT_STANCE,
  DEFAULT_STRIDE_SPEED,
  getAutoWalkSpeed,
  getNextStance,
  getNextStrideSpeed,
  getStanceOption,
  getStrideDampingRate,
  getStrideOption,
  normalizeStance,
  normalizeStrideSpeed,
  type StanceMode,
  type StrideSpeed,
} from '../lib/runwayPose';
import { SpriteCrop } from './SpriteCrop';

interface RunwayStageProps {
  savedSet: Set<number>;
  onToggleSave: (itemIndex: number) => void;
  onAddToCart: (itemIndex: number) => void;
  onShopTheLook: (lookNumber: number) => void;
  initialLookIndex?: number;
  onActiveLookChange?: (lookIndex: number) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  lightingMood: LightingMoodId;
  onSelectLightingMood: (mood: LightingMoodId) => void;
  onDragMotion?: (input: SpatialDragAudioInput) => void;
  onPassLook?: (lookIndex: number, direction: 1 | -1, pan: number, intensity: number) => void;
  onSnapLook?: (lookIndex: number, pan?: number) => void;
  onUserGesture?: () => void;
}

const N = RUNWAY_LOOKS.length;
const STORAGE_STANCE = 'maison_vell_stance_v1';
const STORAGE_STRIDE = 'maison_vell_stride_v1';

function loadLocalStance(): StanceMode {
  try {
    return normalizeStance(localStorage.getItem(STORAGE_STANCE));
  } catch {
    return DEFAULT_STANCE;
  }
}

function loadLocalStride(): StrideSpeed {
  try {
    return normalizeStrideSpeed(localStorage.getItem(STORAGE_STRIDE));
  } catch {
    return DEFAULT_STRIDE_SPEED;
  }
}

export function RunwayStage({
  savedSet,
  onToggleSave,
  onAddToCart,
  onShopTheLook,
  initialLookIndex = 0,
  onActiveLookChange,
  soundEnabled,
  onToggleSound,
  lightingMood,
  onSelectLightingMood,
  onDragMotion,
  onPassLook,
  onSnapLook,
  onUserGesture,
}: RunwayStageProps) {
  const [stance, setStance] = useState<StanceMode>(loadLocalStance);
  const [strideSpeed, setStrideSpeed] = useState<StrideSpeed>(loadLocalStride);
  const [isWalking, setIsWalking] = useState(false);

  const stanceRef = useRef<StanceMode>(stance);
  stanceRef.current = stance;
  const strideSpeedRef = useRef<StrideSpeed>(strideSpeed);
  strideSpeedRef.current = strideSpeed;
  const walkingRef = useRef<boolean>(isWalking);
  walkingRef.current = isWalking;
  const dirtySignalRef = useRef(false);

  const stageRef = useRef<HTMLElement | null>(null);
  const lineRef = useRef<HTMLDivElement | null>(null);
  const fxRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const rollRef = useRef<HTMLSpanElement | null>(null);
  const modelRefs = useRef<Array<HTMLDivElement | null>>([]);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const activeLookCbRef = useRef(onActiveLookChange);
  activeLookCbRef.current = onActiveLookChange;
  const dragMotionCbRef = useRef(onDragMotion);
  dragMotionCbRef.current = onDragMotion;
  const passLookCbRef = useRef(onPassLook);
  passLookCbRef.current = onPassLook;
  const snapLookCbRef = useRef(onSnapLook);
  snapLookCbRef.current = onSnapLook;
  const userGestureCbRef = useRef(onUserGesture);
  userGestureCbRef.current = onUserGesture;

  const pRef = useRef(initialLookIndex);
  const targetRef = useRef(initialLookIndex);
  const lastReportedLookRef = useRef(wrap(Math.round(initialLookIndex), N));

  function handleCycleStance() {
    userGestureCbRef.current?.();
    setStance((prev) => {
      const next = getNextStance(prev);
      stanceRef.current = next;
      dirtySignalRef.current = true;
      try {
        localStorage.setItem(STORAGE_STANCE, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function handleCycleStride() {
    userGestureCbRef.current?.();
    setStrideSpeed((prev) => {
      const next = getNextStrideSpeed(prev);
      strideSpeedRef.current = next;
      try {
        localStorage.setItem(STORAGE_STRIDE, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function handleToggleWalk() {
    userGestureCbRef.current?.();
    setIsWalking((prev) => {
      const next = !prev;
      walkingRef.current = next;
      if (!next) {
        targetRef.current = Math.round(targetRef.current);
      }
      return next;
    });
  }

  // Sync external look jump cleanly without resetting the animation loop
  useEffect(() => {
    const currentWrapped = wrap(Math.round(targetRef.current), N);
    if (initialLookIndex !== currentWrapped) {
      let delta = wrap(initialLookIndex - targetRef.current, N);
      if (delta > N / 2) delta -= N;
      targetRef.current = Math.round(targetRef.current) + delta;
    }
  }, [initialLookIndex]);

  useEffect(() => {
    const stage = stageRef.current;
    const rail = railRef.current;
    const ring = ringRef.current;
    const roll = rollRef.current;
    if (!stage || !rail || !ring || !roll) return;

    const calm = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
    let W = 0;
    let H = 0;
    let base = 0;
    let cardS = 0;
    let side = false;
    let dirty = true;
    let last = 0;
    let rafId = 0;

    let mx = 0;
    let my = 0;
    let cx = 0;
    let cy = 0;
    let parX = 0;
    let parY = 0;
    let targetParX = 0;
    let targetParY = 0;
    let pointerXNorm = 0.62;
    let down = false;
    let sx = 0;
    let st = 0;
    let moved = 0;
    let wheelT = 0;

    const filterCache = RUNWAY_LOOKS.map(() => '');
    const opacityCache = RUNWAY_LOOKS.map(() => '');
    const svgCache: Array<SVGSVGElement | null> = RUNWAY_LOOKS.map(() => null);
    const poseState = RUNWAY_LOOKS.map(() => ({
      rotateDeg: 0,
      skewXDeg: 0,
      scaleX: 1,
      scaleY: 1,
      bobPx: 0,
    }));
    const ratios = RUNWAY_LOOKS.map((l) => (l.x1 - l.x0) / (MODEL_Y1 - MODEL_Y0));
    let motionEnergy = 0;

    function size() {
      if (!stage || !rail) return;
      W = stage.clientWidth;
      H = stage.clientHeight;
      base = H * 1.2;
      side = window.innerWidth <= 820;
      modelRefs.current.forEach((el, i) => {
        if (!el) return;
        el.style.width = `${base * ratios[i]}px`;
        el.style.height = `${base}px`;
        svgCache[i] = el.querySelector('svg');
      });
      cardS = side ? 160 : rail.clientHeight / 3;
      cardRefs.current.forEach((c) => {
        if (!c) return;
        c.style.height = side ? '100%' : `${cardS}px`;
      });
      dirty = true;
    }

    function paint() {
      if (!roll || !stage) return;
      const p = pRef.current;
      const activePar = side || calm ? 0 : 1;
      const lineParallax = computeParallaxOffset(1, parX * activePar, parY * activePar, W, H);
      if (lineRef.current) {
        lineRef.current.style.transform = `perspective(1400px) rotateY(${lineParallax.rotateYDeg.toFixed(3)}deg) rotateX(${lineParallax.rotateXDeg.toFixed(3)}deg)`;
      }
      if (fxRef.current) {
        fxRef.current.style.transform = `translate3d(${lineParallax.bgX.toFixed(1)}px,${lineParallax.bgY.toFixed(1)}px,0)`;
      }
      modelRefs.current.forEach((el, i) => {
        if (!el) return;
        const tf = computeModelTransform(i, p, N, W, H, base, ratios[i]);
        const po = computeParallaxOffset(tf.depth, parX * activePar, parY * activePar, W, H);
        el.style.transform = `translate3d(${(tf.x + po.dx).toFixed(1)}px,${(tf.y + po.dy).toFixed(1)}px,0) scale(${tf.scale.toFixed(4)})`;
        const svg = svgCache[i];
        if (svg) {
          const ps = poseState[i];
          svg.style.transform = `translate3d(0,${ps.bobPx.toFixed(2)}px,0) rotate(${ps.rotateDeg.toFixed(2)}deg) skewX(${ps.skewXDeg.toFixed(2)}deg) scale(${ps.scaleX.toFixed(4)},${ps.scaleY.toFixed(4)})`;
        }
        const fs = tf.blurPx < 0.2 ? 'none' : `blur(${tf.blurPx.toFixed(1)}px)`;
        const o = tf.opacity.toFixed(3);
        if (fs !== filterCache[i]) {
          filterCache[i] = fs;
          el.style.filter = fs;
        }
        if (o !== opacityCache[i]) {
          opacityCache[i] = o;
          el.style.opacity = o;
        }
        el.style.zIndex = String(tf.zIndex);
      });

      cardRefs.current.forEach((c, i) => {
        if (!c) return;
        const offset = computeCardOffset(i, p, cardS, CATALOG_ITEMS.length);
        c.style.transform = side
          ? `translate3d(${offset.toFixed(1)}px,0,0)`
          : `translate3d(0,${offset.toFixed(1)}px,0)`;
      });

      const firstB = roll.firstElementChild as HTMLElement | null;
      const lineH = firstB ? firstB.offsetHeight : 38;
      roll.style.transform = `translate3d(0,${(-wrap(p, N) * lineH).toFixed(1)}px,0)`;

      const lookIdx = wrap(Math.round(p), N);
      stage.dataset.look = String(FIRST_LOOK + lookIdx);
      if (lookIdx !== lastReportedLookRef.current) {
        lastReportedLookRef.current = lookIdx;
        activeLookCbRef.current?.(lookIdx);
      }
    }

    function frame(now: number) {
      const dt = Math.min(50, now - last) || 16;
      last = now;
      const was = pRef.current;
      const wasParX = parX;
      const wasParY = parY;

      if (walkingRef.current && !down) {
        targetRef.current += getAutoWalkSpeed(strideSpeedRef.current) * (dt / 1000);
      }

      const dampingRate = getStrideDampingRate(strideSpeedRef.current);
      pRef.current = stepEase(pRef.current, targetRef.current, dt, calm, dampingRate);
      // Softly relax parallax during active drag so pointer tracking feels direct
      const dragAtten = down ? 0.35 : 1;
      parX = stepParallax(parX, targetParX * dragAtten, dt, calm || side);
      parY = stepParallax(parY, targetParY * dragAtten, dt, calm || side);
      const signedVelocity = (pRef.current - was) / (dt / 1000);
      const targetEnergy = clamp(Math.abs(signedVelocity) / 0.85, 0, 1);
      motionEnergy += (targetEnergy - motionEnergy) * (1 - Math.exp(-dt * 0.01));

      // Smoothly interpolate heel-anchored model stance variations
      let poseChanged = dirtySignalRef.current;
      dirtySignalRef.current = false;
      const poseAlpha = calm ? 1 : 1 - Math.exp(-dt * 0.011);
      const stridePhase = pRef.current * Math.PI * 2;
      for (let i = 0; i < N; i++) {
        let d = wrap(i - pRef.current, N);
        if (d > N - 1) d -= N;
        const desired = computeStancePose(stanceRef.current, i, d, stridePhase, motionEnergy);
        const cur = poseState[i];
        const nextRot = cur.rotateDeg + (desired.rotateDeg - cur.rotateDeg) * poseAlpha;
        const nextSkew = cur.skewXDeg + (desired.skewXDeg - cur.skewXDeg) * poseAlpha;
        const nextSx = cur.scaleX + (desired.scaleX - cur.scaleX) * poseAlpha;
        const nextSy = cur.scaleY + (desired.scaleY - cur.scaleY) * poseAlpha;
        const nextBob = cur.bobPx + (desired.bobPx - cur.bobPx) * poseAlpha;
        if (
          Math.abs(nextRot - cur.rotateDeg) > 0.008 ||
          Math.abs(nextSkew - cur.skewXDeg) > 0.008 ||
          Math.abs(nextSx - cur.scaleX) > 0.0004 ||
          Math.abs(nextSy - cur.scaleY) > 0.0004 ||
          Math.abs(nextBob - cur.bobPx) > 0.04
        ) {
          poseChanged = true;
        }
        cur.rotateDeg = nextRot;
        cur.skewXDeg = nextSkew;
        cur.scaleX = nextSx;
        cur.scaleY = nextSy;
        cur.bobPx = nextBob;
      }

      dragMotionCbRef.current?.({
        signedVelocity,
        lookPos: pRef.current,
        pointerXNorm,
        isDragging: down,
      });
      if (pRef.current !== was) {
        const passCue = computePassCue(was, pRef.current, signedVelocity, N);
        if (passCue && Math.abs(signedVelocity) > 0.18) {
          passLookCbRef.current?.(
            passCue.lookIndex,
            passCue.direction,
            passCue.pan,
            passCue.intensity,
          );
        }
      }
      if (
        pRef.current !== was ||
        Math.abs(parX - wasParX) > 0.0004 ||
        Math.abs(parY - wasParY) > 0.0004 ||
        poseChanged ||
        dirty
      ) {
        dirty = false;
        paint();
      }
      cx += (mx - cx) * 0.32;
      cy += (my - cy) * 0.32;
      if (ring) {
        ring.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`;
      }
      rafId = requestAnimationFrame(frame);
    }

    const PULL = () => Math.max(150, W * 0.2);

    const onPointerEnter = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') ring.classList.add('show');
    };
    const onPointerLeave = () => {
      ring.classList.remove('show');
      targetParX = 0;
      targetParY = 0;
    };
    const onPointerMove = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      mx = e.clientX - r.left;
      my = e.clientY - r.top;
      pointerXNorm = r.width > 0 ? clamp(mx / r.width, 0, 1) : 0.62;
      if (e.pointerType === 'mouse' && r.width > 0 && r.height > 0) {
        targetParX = clamp((mx / r.width - 0.5) * 2, -1, 1);
        targetParY = clamp((my / r.height - 0.5) * 2, -1, 1);
      }
      if (!down) return;
      const dx = e.clientX - sx;
      moved = Math.max(moved, Math.abs(dx));
      targetRef.current = st + dx / PULL();
    };
    const onPointerDown = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('a,button,[role="toolbar"]')) return;
      if (walkingRef.current) {
        walkingRef.current = false;
        setIsWalking(false);
      }
      userGestureCbRef.current?.();
      const r = stage.getBoundingClientRect();
      pointerXNorm = r.width > 0 ? clamp((e.clientX - r.left) / r.width, 0, 1) : 0.62;
      down = true;
      sx = e.clientX;
      st = targetRef.current;
      moved = 0;
      stage.setPointerCapture(e.pointerId);
      ring.classList.add('drag');
    };
    const onRelease = (e: PointerEvent) => {
      if (!down) return;
      down = false;
      ring.classList.remove('drag');
      const prevRounded = Math.round(st);
      if (moved < 6) {
        const hit = document
          .elementsFromPoint(e.clientX, e.clientY)
          .find((x) => x instanceof HTMLElement && x.classList.contains('mv-m')) as
          | HTMLElement
          | undefined;
        if (hit && hit.dataset.i !== undefined) {
          let d = wrap(Number(hit.dataset.i) - targetRef.current, N);
          d = Math.round(d);
          if (d > 0 && d < N) {
            targetRef.current = Math.round(targetRef.current) + d;
            snapLookCbRef.current?.(wrap(targetRef.current, N), clamp((pointerXNorm - 0.5) * 0.85, -0.5, 0.5));
          }
        }
      } else {
        targetRef.current = Math.round(targetRef.current);
        if (targetRef.current !== prevRounded) {
          const dir = targetRef.current > prevRounded ? 1 : -1;
          snapLookCbRef.current?.(wrap(targetRef.current, N), dir * 0.2);
        }
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (walkingRef.current) {
        walkingRef.current = false;
        setIsWalking(false);
      }
      userGestureCbRef.current?.();
      targetRef.current += clamp(e.deltaY + e.deltaX, -120, 120) / 420;
      window.clearTimeout(wheelT);
      wheelT = window.setTimeout(() => {
        const snapped = Math.round(targetRef.current);
        const wrappedSnapped = wrap(snapped, N);
        const changed = wrappedSnapped !== lastReportedLookRef.current;
        targetRef.current = snapped;
        if (changed) {
          const dir = e.deltaY + e.deltaX >= 0 ? 1 : -1;
          snapLookCbRef.current?.(wrappedSnapped, dir * 0.16);
        }
      }, 150);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (walkingRef.current) {
          walkingRef.current = false;
          setIsWalking(false);
        }
        userGestureCbRef.current?.();
        targetRef.current = Math.round(targetRef.current) + 1;
        snapLookCbRef.current?.(wrap(targetRef.current, N), 0.22);
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (walkingRef.current) {
          walkingRef.current = false;
          setIsWalking(false);
        }
        userGestureCbRef.current?.();
        targetRef.current = Math.round(targetRef.current) - 1;
        snapLookCbRef.current?.(wrap(targetRef.current, N), -0.22);
      }
    };

    stage.addEventListener('pointerenter', onPointerEnter);
    stage.addEventListener('pointerleave', onPointerLeave);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointerup', onRelease);
    stage.addEventListener('pointercancel', onRelease);
    stage.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', size);

    size();
    paint();
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(wheelT);
      dragMotionCbRef.current?.({
        signedVelocity: 0,
        lookPos: pRef.current,
        pointerXNorm: 0.62,
        isDragging: false,
      });
      stage.removeEventListener('pointerenter', onPointerEnter);
      stage.removeEventListener('pointerleave', onPointerLeave);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointerup', onRelease);
      stage.removeEventListener('pointercancel', onRelease);
      stage.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', size);
    };
  }, []);

  return (
    <main className="mv-main">
      <section
        ref={stageRef}
        className="mv-stage"
        id="stage"
        data-testid="runway-stage"
        data-look={FIRST_LOOK}
        aria-label="Runway looks. Drag, scroll or use the arrow keys to change look."
        data-lighting={lightingMood}
        data-stance={stance}
        data-stride={strideSpeed}
        data-walking={isWalking ? 'true' : 'false'}
        tabIndex={0}
      >
        <div className="mv-lighting-fx" ref={fxRef} aria-hidden="true" />
        <div className="mv-line" ref={lineRef} id="line">
          {RUNWAY_LOOKS.map((look, i) => (
            <div
              key={look.number}
              ref={(el) => {
                modelRefs.current[i] = el;
              }}
              className="mv-m"
              data-i={i}
              aria-label={`Look ${look.number}: ${look.label}`}
            >
              <SpriteCrop
                href={MODELS_SHEET}
                x0={look.x0}
                y0={MODEL_Y0}
                w={look.x1 - look.x0}
                h={MODEL_Y1 - MODEL_Y0}
                sheetW={MODEL_SHEET_W}
                sheetH={MODEL_SHEET_H}
              />
            </div>
          ))}
        </div>

        <div className="mv-intro">
          <h2 className="wide">Spring Summer 2027</h2>
          <p>
            A study in softness and strength. The new season collection from RAI&amp;CO. blends
            delicate textures and modern silhouettes, crafted for a more beautiful tomorrow.
          </p>
        </div>

        <div className="mv-lighting wide" role="radiogroup" aria-label="Runway lighting mood">
          {LIGHTING_MOODS.map((mood) => {
            const active = lightingMood === mood.id;
            return (
              <button
                key={mood.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={mood.ariaLabel}
                className={active ? 'mv-mood-btn on' : 'mv-mood-btn'}
                onClick={() => onSelectLightingMood(mood.id)}
              >
                <span className="mv-mood-dot" aria-hidden="true" />
                <span className="mv-mood-label-full">{mood.label}</span>
                <span className="mv-mood-label-short">{mood.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <div
          className="mv-toolbar wide"
          role="toolbar"
          aria-label="Runway stance and stride controls"
        >
          <button
            type="button"
            className={stance !== 'classic' ? 'mv-tool-btn on' : 'mv-tool-btn'}
            aria-label={getStanceOption(stance).ariaLabel}
            onClick={handleCycleStance}
          >
            <PersonStanding aria-hidden="true" />
            <span className="mv-tool-key">Stance</span>
            <span className="mv-tool-val">{getStanceOption(stance).shortLabel}</span>
          </button>

          <span className="mv-tool-sep" aria-hidden="true" />

          <button
            type="button"
            className={strideSpeed !== 'normal' ? 'mv-tool-btn on' : 'mv-tool-btn'}
            aria-label={getStrideOption(strideSpeed).ariaLabel}
            onClick={handleCycleStride}
          >
            <Footprints aria-hidden="true" />
            <span className="mv-tool-key">Stride</span>
            <span className="mv-tool-val">{getStrideOption(strideSpeed).label}</span>
          </button>

          <span className="mv-tool-sep" aria-hidden="true" />

          <button
            type="button"
            className={isWalking ? 'mv-tool-play on' : 'mv-tool-play'}
            aria-pressed={isWalking}
            aria-label={isWalking ? 'Pause runway stride walk' : 'Start runway stride walk'}
            onClick={handleToggleWalk}
          >
            {isWalking ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          </button>
        </div>

        <div className="mv-tag">
          <div className="mv-look wide" aria-live="polite">
            <span>Look</span>
            <span className="mv-win">
              <span className="mv-roll" ref={rollRef} id="roll">
                {Array.from({ length: N + 1 }, (_, idx) => (
                  <b key={idx}>{FIRST_LOOK + (idx % N)}</b>
                ))}
              </span>
            </span>
          </div>
          <button
            type="button"
            className="mv-shop wide"
            onClick={() => onShopTheLook(FIRST_LOOK + wrap(Math.round(pRef.current), N))}
          >
            Shop the look
          </button>
        </div>

        <button
          type="button"
          className="mv-sound wide"
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? 'Mute runway sound' : 'Enable runway sound'}
          onClick={onToggleSound}
        >
          {soundEnabled ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
          <span>{soundEnabled ? 'Sound On' : 'Sound Off'}</span>
        </button>

        <div className="mv-ring" ref={ringRef} id="ring" />
      </section>

      <aside className="mv-rail" ref={railRef} id="rail" aria-label="Pieces in this look">
        {CATALOG_ITEMS.map((item, i) => {
          const isSaved = savedSet.has(item.index);
          return (
            <article
              key={item.index}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              className={i % 2 ? 'mv-card alt' : 'mv-card'}
            >
              <button
                type="button"
                className="mv-fav"
                aria-pressed={isSaved}
                aria-label={`Save ${item.name}`}
                onClick={() => onToggleSave(item.index)}
              >
                <svg viewBox="0 0 24 24">
                  <path d="M12 20S3.5 15 3.5 9A4.6 4.6 0 0 1 12 6.6 4.6 4.6 0 0 1 20.5 9C20.5 15 12 20 12 20Z" />
                </svg>
              </button>
              <span className="mv-shot">
                <SpriteCrop
                  href={PIECES_SHEET}
                  x0={item.x0}
                  y0={item.y0}
                  w={item.x1 - item.x0}
                  h={item.y1 - item.y0}
                  sheetW={PIECE_SHEET_W}
                  sheetH={PIECE_SHEET_H}
                />
              </span>
              <div className="mv-meta">
                <h3 className="wide">{item.name}</h3>
                <span>{item.price}</span>
                <button
                  type="button"
                  className="mv-add"
                  aria-label={`Add ${item.name} to cart`}
                  onClick={() => onAddToCart(item.index)}
                />
              </div>
            </article>
          );
        })}
      </aside>
    </main>
  );
}
