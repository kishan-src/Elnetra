import {
  clampPan,
  computeDragAudioParams,
  computeSpatialDragState,
  getFabricProfile,
  getLookFrequency,
  type SpatialDragAudioInput,
} from './audioMath';

/**
 * Procedural Web Audio API engine for RAI&CO.'s spatial runway hall,
 * dual-layer garment-matched fabric rustle, and acoustic spatial pass/snap cues.
 * Zero external audio files.
 */
export class RunwayAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private silkBuffer: AudioBuffer | null = null;
  private dragPan: StereoPannerNode | null = null;
  private bodyGain: GainNode | null = null;
  private bodyFilter: BiquadFilterNode | null = null;
  private weaveGain: GainNode | null = null;
  private weaveFilter: BiquadFilterNode | null = null;
  private flutterLfo: OscillatorNode | null = null;
  private flutterGain: GainNode | null = null;
  private enabled = false;
  private lastSnapMs = 0;
  private lastPassMs = 0;
  private disposed = false;

  private createPanner(ctx: AudioContext, initialPan = 0): StereoPannerNode | null {
    if (typeof ctx.createStereoPanner !== 'function') return null;
    const panner = ctx.createStereoPanner();
    panner.pan.value = clampPan(initialPan);
    return panner;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number, warmth: 'pink' | 'silk'): AudioBuffer {
    const bufferLen = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (warmth === 'pink') {
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.008) * 0.9;
      }
    } else {
      // Slightly crisper high-mid silk/weave texture with subtle grain modulation
      let prev = 0;
      let env = 0;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        const hp = white - prev * 0.58;
        prev = white;
        env = env * 0.9985 + (0.65 + Math.random() * 0.55) * 0.0015;
        data[i] = hp * env * 0.55;
      }
    }

    return buffer;
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 0. Subtle stereo early-reflection salon bus (zero external impulse files)
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 1;
    this.reverbSend = reverbSend;

    const rvFilter = ctx.createBiquadFilter();
    rvFilter.type = 'lowpass';
    rvFilter.frequency.value = 1850;
    rvFilter.Q.value = 0.5;
    reverbSend.connect(rvFilter);

    const delayL = ctx.createDelay(0.5);
    const delayR = ctx.createDelay(0.5);
    delayL.delayTime.value = 0.078;
    delayR.delayTime.value = 0.116;

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.24;
    fbR.gain.value = 0.26;

    const wetL = ctx.createGain();
    const wetR = ctx.createGain();
    wetL.gain.value = 0.2;
    wetR.gain.value = 0.2;

    rvFilter.connect(delayL);
    rvFilter.connect(delayR);
    // Gentle cross-feedback for spacious stone gallery diffusion
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);

    const panL = this.createPanner(ctx, -0.68);
    const panR = this.createPanner(ctx, 0.68);
    delayL.connect(wetL);
    delayR.connect(wetR);
    if (panL && panR) {
      wetL.connect(panL);
      panL.connect(master);
      wetR.connect(panR);
      panR.connect(master);
    } else {
      wetL.connect(master);
      wetR.connect(master);
    }

    // 1. Stereo ambient runway hall air bed (uncorrelated L/R pink noise + gentle breathing LFO)
    const pinkBufferL = this.createNoiseBuffer(ctx, 3.2, 'pink');
    const pinkBufferR = this.createNoiseBuffer(ctx, 3.5, 'pink');
    const silkBuffer = this.createNoiseBuffer(ctx, 2.9, 'silk');
    this.silkBuffer = silkBuffer;

    const ambGain = ctx.createGain();
    ambGain.gain.value = 0.052;
    ambGain.connect(master);

    const makeAirChannel = (buffer: AudioBuffer, panValue: number, cutoff: number, lfoRate: number) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      filter.Q.value = 0.65;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = lfoRate;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 62;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      src.connect(filter);
      const panner = this.createPanner(ctx, panValue);
      if (panner) {
        filter.connect(panner);
        panner.connect(ambGain);
      } else {
        filter.connect(ambGain);
      }
      src.start();
    };

    makeAirChannel(pinkBufferL, -0.52, 240, 0.095);
    makeAirChannel(pinkBufferR, 0.52, 275, 0.125);

    // Subtle warm harmonic room pad (D2, A2, F#3 low-passed)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 285;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.17;
    padFilter.connect(padGain);
    padGain.connect(ambGain);

    [73.42, 110.0, 185.0].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = idx === 1 ? 3 : idx === 2 ? -4 : 0;
      osc.connect(padFilter);
      osc.start();
    });

    // 2. Dual-layer spatial fabric rustle bus (body drape + crisp weave shimmer)
    const dragPan = this.createPanner(ctx, 0.1);
    const dragOut = ctx.createGain();
    dragOut.gain.value = 1;
    if (dragPan) {
      dragOut.connect(dragPan);
      dragPan.connect(master);
      const dragVerb = ctx.createGain();
      dragVerb.gain.value = 0.34;
      dragPan.connect(dragVerb);
      dragVerb.connect(reverbSend);
      this.dragPan = dragPan;
    } else {
      dragOut.connect(master);
      const dragVerb = ctx.createGain();
      dragVerb.gain.value = 0.3;
      dragOut.connect(dragVerb);
      dragVerb.connect(reverbSend);
    }

    // 2a. Body cloth weight layer (pink noise through low-mid band-pass)
    const bodySource = ctx.createBufferSource();
    bodySource.buffer = pinkBufferL;
    bodySource.loop = true;

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'bandpass';
    bodyFilter.frequency.value = 340;
    bodyFilter.Q.value = 1.05;
    this.bodyFilter = bodyFilter;

    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0;
    this.bodyGain = bodyGain;

    bodySource.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(dragOut);
    bodySource.start();

    // 2b. Weave / pleat / feather rustle layer (textured silk noise through high-mid band-pass)
    const weaveSource = ctx.createBufferSource();
    weaveSource.buffer = silkBuffer;
    weaveSource.loop = true;

    const weaveFilter = ctx.createBiquadFilter();
    weaveFilter.type = 'bandpass';
    weaveFilter.frequency.value = 2150;
    weaveFilter.Q.value = 1.6;
    this.weaveFilter = weaveFilter;

    const weaveMod = ctx.createGain();
    weaveMod.gain.value = 1;

    const weaveGain = ctx.createGain();
    weaveGain.gain.value = 0;
    this.weaveGain = weaveGain;

    const flutterLfo = ctx.createOscillator();
    flutterLfo.type = 'triangle';
    flutterLfo.frequency.value = 11.5;
    const flutterGain = ctx.createGain();
    flutterGain.gain.value = 0;
    flutterLfo.connect(flutterGain);
    flutterGain.connect(weaveMod.gain);
    flutterLfo.start();
    this.flutterLfo = flutterLfo;
    this.flutterGain = flutterGain;

    weaveSource.connect(weaveFilter);
    weaveFilter.connect(weaveMod);
    weaveMod.connect(weaveGain);
    weaveGain.connect(dragOut);
    weaveSource.start();

    return ctx;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(1.0, now, 0.35);
      // Soft welcome harmonic breath slightly right of center
      this.playSnapCue(0, 0.45, 0.14);
    } else if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0, now, 0.18);
      if (this.bodyGain) this.bodyGain.gain.setTargetAtTime(0, now, 0.04);
      if (this.weaveGain) this.weaveGain.gain.setTargetAtTime(0, now, 0.04);
    }
  }

  public unlockIfEnabled(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  /**
   * Backwards-compatible scalar velocity updater for simple callers.
   */
  public updateDragVelocity(looksPerSecond: number): void {
    if (!this.enabled || !this.ctx || !this.bodyGain || !this.bodyFilter || this.ctx.state !== 'running') {
      return;
    }
    const { gain, filterHz } = computeDragAudioParams(looksPerSecond);
    const now = this.ctx.currentTime;
    this.bodyGain.gain.setTargetAtTime(gain, now, 0.045);
    this.bodyFilter.frequency.setTargetAtTime(filterHz, now, 0.06);
  }

  /**
   * Updates stereo-panned dual-layer garment fabric rustle from runway drag telemetry.
   */
  public updateDragMotion(input: SpatialDragAudioInput): void {
    if (
      !this.enabled ||
      !this.ctx ||
      !this.bodyGain ||
      !this.bodyFilter ||
      !this.weaveGain ||
      !this.weaveFilter ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const state = computeSpatialDragState(input);
    const now = this.ctx.currentTime;

    this.bodyGain.gain.setTargetAtTime(state.bodyGain, now, 0.042);
    this.bodyFilter.frequency.setTargetAtTime(state.bodyFilterHz, now, 0.055);
    this.bodyFilter.Q.setTargetAtTime(state.bodyQ, now, 0.08);

    this.weaveGain.gain.setTargetAtTime(state.weaveGain, now, 0.036);
    this.weaveFilter.frequency.setTargetAtTime(state.weaveFilterHz, now, 0.05);
    this.weaveFilter.Q.setTargetAtTime(state.weaveQ, now, 0.08);

    if (this.flutterLfo && this.flutterGain) {
      this.flutterLfo.frequency.setTargetAtTime(state.flutterHz, now, 0.08);
      this.flutterGain.gain.setTargetAtTime(state.flutterDepth, now, 0.06);
    }

    if (this.dragPan) {
      this.dragPan.pan.setTargetAtTime(state.pan, now, 0.05);
    }
  }

  /**
   * Delicate spatialized acoustic pass-by cue when a model glides across the focal plane
   * during dragging or scrolling: subtle cloth flick + directional harmonic air chime.
   */
  public playPassCue(lookIndex: number, direction: 1 | -1, pan = 0, intensity = 0.6): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastPassMs < 110) return;
    this.lastPassMs = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const profile = getFabricProfile(lookIndex);
    const scale = Math.min(1, Math.max(0.22, intensity));
    const freq = getLookFrequency(lookIndex);

    // Output panner drifts subtly across the runway in the direction of motion
    const panner = this.createPanner(ctx, pan);
    if (panner) {
      const targetPan = clampPan(pan - direction * 0.16);
      panner.pan.setValueAtTime(clampPan(pan), now);
      panner.pan.linearRampToValueAtTime(targetPan, now + 0.24);
      panner.connect(this.masterGain);
      if (this.reverbSend) {
        const sendGain = ctx.createGain();
        sendGain.gain.value = 0.42;
        panner.connect(sendGain);
        sendGain.connect(this.reverbSend);
      }
    }
    const dest = panner ?? this.masterGain;

    // 1. Whispered directional cloth-brush micro-swell (reusing cached silk noise buffer)
    const brushBuf = this.silkBuffer ?? this.createNoiseBuffer(ctx, 0.25, 'silk');
    const brushSrc = ctx.createBufferSource();
    brushSrc.buffer = brushBuf;
    const maxOffset = Math.max(0, brushBuf.duration - 0.24);
    const offset = Math.random() * maxOffset;

    const brushFilter = ctx.createBiquadFilter();
    brushFilter.type = 'bandpass';
    brushFilter.frequency.setValueAtTime(profile.weaveBaseHz * 0.85, now);
    brushFilter.frequency.exponentialRampToValueAtTime(profile.weaveBaseHz * 1.28, now + 0.14);
    brushFilter.Q.value = Math.max(1.2, profile.weaveQ);

    const brushEnv = ctx.createGain();
    brushEnv.gain.setValueAtTime(0.0001, now);
    brushEnv.gain.linearRampToValueAtTime(0.036 * scale * profile.rustleWeight, now + 0.032);
    brushEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

    brushSrc.connect(brushFilter);
    brushFilter.connect(brushEnv);
    brushEnv.connect(dest);
    brushSrc.start(now, offset, 0.22);

    // 2. Soft muted acoustic overtone tick tied to the passing look
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * (direction === 1 ? 1.5 : 1.0), now);

    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.setValueAtTime(Math.round(980 * profile.cueBrightness), now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.022 * scale, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    osc.connect(toneFilter);
    toneFilter.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  /**
   * Soft felt-muted harmonic tone + whisper sub-detent when snapping onto a look,
   * placed softly in stereo space with salon early reflections.
   */
  public playSnapCue(lookIndex: number, intensity = 1, pan = 0.14): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastSnapMs < 95) return;
    this.lastSnapMs = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const profile = getFabricProfile(lookIndex);
    const scale = Math.min(1, Math.max(0.25, intensity));
    const freq = getLookFrequency(lookIndex);

    const panner = this.createPanner(ctx, pan);
    if (panner) {
      panner.connect(this.masterGain);
      if (this.reverbSend) {
        const sendGain = ctx.createGain();
        sendGain.gain.value = 0.45;
        panner.connect(sendGain);
        sendGain.connect(this.reverbSend);
      }
    }
    const dest = panner ?? this.masterGain;

    // Muted bell/felt note
    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.setValueAtTime(Math.round(1350 * profile.cueBrightness), now);
    toneFilter.frequency.exponentialRampToValueAtTime(480, now + 0.3);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.052 * scale, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    osc.connect(toneFilter);
    toneFilter.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + 0.4);

    // Delicate tactile low detent thump (centered for physical weight)
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(108, now);
    thump.frequency.exponentialRampToValueAtTime(54, now + 0.09);

    const thumpEnv = ctx.createGain();
    thumpEnv.gain.setValueAtTime(0.0001, now);
    thumpEnv.gain.linearRampToValueAtTime(0.03 * scale, now + 0.008);
    thumpEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.115);

    thump.connect(thumpEnv);
    thumpEnv.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.13);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.reverbSend = null;
    this.silkBuffer = null;
    this.dragPan = null;
    this.bodyGain = null;
    this.bodyFilter = null;
    this.weaveGain = null;
    this.weaveFilter = null;
    this.flutterLfo = null;
    this.flutterGain = null;
  }
}
