/**
 * Realistic Stadium Foley & Arena Audio Engine for Solar Striker 3D.
 * Built with:
 * - Procedural stereo stadium ConvolverNode reverb (early reflections + tail)
 * - Pink/brown noise buffers for warm, organic impacts and living crowd roar
 * - Formant-filtered live crowd ambience bed scaling with rally excitement
 * - Authentic referee trill whistle, composite paddle smack, glass rail clack,
 *   stadium brass foghorn, coin clink, and tight stadium-percussion groove
 */

export type AudioMode = 'arena' | 'hype' | 'mute';

export class SolarSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdFilterA: BiquadFilterNode | null = null;
  private crowdFilterB: BiquadFilterNode | null = null;
  private crowdSource: AudioBufferSourceNode | null = null;

  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;
  private brownNoise: AudioBuffer | null = null;

  private audioMode: AudioMode = 'arena';
  private sfxEnabled = true;
  private beatTimer: number | null = null;
  private beatStep = 0;
  private lastPaddleSfxTime = 0;
  private lastWallSfxTime = 0;
  private duckTimeout: number | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.82;

      // Gentle master dynamics compressor so impacts punch hard without clipping
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 12;
      comp.ratio.value = 4.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      this.whiteNoise = this.buildNoiseBuffer(this.ctx, 'white', 2.0);
      this.pinkNoise = this.buildNoiseBuffer(this.ctx, 'pink', 3.0);
      this.brownNoise = this.buildNoiseBuffer(this.ctx, 'brown', 4.0);

      // Stereo stadium convolution reverb impulse
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.buildStadiumImpulse(this.ctx);
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.34;
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(this.masterGain);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.sfxEnabled ? 0.92 : 0;
      this.sfxBus.connect(this.masterGain);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.audioMode === 'hype' ? 0.48 : 0;
      this.musicBus.connect(this.masterGain);

      this.startCrowdAmbience();
      this.startStadiumGroove();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public getAudioMode(): AudioMode {
    return this.audioMode;
  }

  public setAudioMode(mode: AudioMode): void {
    this.audioMode = mode;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.crowdGain) {
      this.crowdGain.gain.setTargetAtTime(mode === 'mute' ? 0 : mode === 'arena' ? 0.16 : 0.11, t, 0.2);
    }
    if (this.musicBus) {
      this.musicBus.gain.setTargetAtTime(mode === 'hype' ? 0.48 : 0, t, 0.14);
    }
  }

  public cycleAudioMode(): AudioMode {
    const next: AudioMode =
      this.audioMode === 'arena' ? 'hype' : this.audioMode === 'hype' ? 'mute' : 'arena';
    this.setAudioMode(next);
    return next;
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(enabled ? 0.92 : 0, this.ctx.currentTime, 0.05);
    }
  }

  public isSfxOn(): boolean {
    return this.sfxEnabled;
  }

  public isMusicOn(): boolean {
    return this.audioMode !== 'mute';
  }

  public setCrowdExcitement(level: number): void {
    if (!this.ctx || !this.crowdGain || this.audioMode === 'mute') return;
    const clamped = Math.max(0, Math.min(1, level));
    const base = this.audioMode === 'arena' ? 0.14 : 0.09;
    this.crowdGain.gain.setTargetAtTime(base + clamped * 0.26, this.ctx.currentTime, 0.35);
    if (this.crowdFilterA) {
      this.crowdFilterA.frequency.setTargetAtTime(340 + clamped * 160, this.ctx.currentTime, 0.3);
    }
    if (this.crowdFilterB) {
      this.crowdFilterB.frequency.setTargetAtTime(980 + clamped * 620, this.ctx.currentTime, 0.3);
    }
  }

  private buildNoiseBuffer(
    ctx: AudioContext,
    type: 'white' | 'pink' | 'brown',
    durationSec: number,
  ): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (type === 'white') {
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      } else if (type === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.016898;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.095;
          b6 = w * 0.115926;
        }
      } else {
        let last = 0;
        for (let i = 0; i < length; i++) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.02 * w) / 1.02;
          data[i] = last * 3.1;
        }
      }
    }
    return buffer;
  }

  private buildStadiumImpulse(ctx: AudioContext): AudioBuffer {
    const duration = 1.9;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 2.8);
        // Subtle early reflections like open-bowl glass + distant concrete stand
        const early =
          i === Math.floor(ctx.sampleRate * 0.045) ||
          i === Math.floor(ctx.sampleRate * 0.092) ||
          i === Math.floor(ctx.sampleRate * 0.14)
            ? 0.48
            : 0;
        d[i] = ((Math.random() * 2 - 1) * env * 0.38) + early;
      }
    }
    return buf;
  }

  private startCrowdAmbience(): void {
    if (!this.ctx || !this.pinkNoise || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoise;
    src.loop = true;

    const filterA = this.ctx.createBiquadFilter();
    filterA.type = 'bandpass';
    filterA.frequency.value = 380;
    filterA.Q.value = 0.7;

    const filterB = this.ctx.createBiquadFilter();
    filterB.type = 'bandpass';
    filterB.frequency.value = 1040;
    filterB.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.value = this.audioMode === 'mute' ? 0 : 0.14;

    src.connect(filterA);
    src.connect(filterB);
    filterA.connect(gain);
    filterB.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.crowdSource = src;
    this.crowdFilterA = filterA;
    this.crowdFilterB = filterB;
    this.crowdGain = gain;
  }

  /**
   * Tight acoustic/percussive sports-arena stomp-clap & sub-bass groove (104 BPM).
   * Zero generic AI synthwave arpeggios!
   */
  private startStadiumGroove(): void {
    if (this.beatTimer !== null) return;
    const stepMs = (60 / 104 / 4) * 1000;
    this.beatTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicBus || this.ctx.state !== 'running' || this.audioMode !== 'hype') {
        return;
      }
      this.playGrooveStep(this.beatStep);
      this.beatStep = (this.beatStep + 1) % 32;
    }, stepMs);
  }

  private playGrooveStep(step: number): void {
    const ctx = this.ctx!;
    const out = this.musicBus!;
    const t = ctx.currentTime + 0.01;
    const inBar = step % 16;

    // Punchy acoustic stadium kick pattern (boom-boom... clap!)
    if (inBar === 0 || inBar === 2 || inBar === 8 || inBar === 10) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.12);
      g.gain.setValueAtTime(inBar === 0 || inBar === 8 ? 0.72 : 0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.23);

      // Subtle warm bass drum beater thud
      if (this.brownNoise) {
        const n = ctx.createBufferSource();
        n.buffer = this.brownNoise;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 340;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.32, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        n.connect(lp);
        lp.connect(ng);
        ng.connect(out);
        n.start(t);
        n.stop(t + 0.07);
      }
    }

    // Crisp stadium multi-clap on 4 & 12 (with slight human flam timing!)
    if ((inBar === 4 || inBar === 12) && this.pinkNoise) {
      for (const delay of [0, 0.012, 0.025]) {
        const src = ctx.createBufferSource();
        src.buffer = this.pinkNoise;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1650 + Math.random() * 450;
        bp.Q.value = 1.4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.28, t + delay);
        g.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.12);
        src.connect(bp);
        bp.connect(g);
        g.connect(out);
        if (this.reverbSend) g.connect(this.reverbSend);
        src.start(t + delay);
        src.stop(t + delay + 0.13);
      }
    }

    // Tight swung shaker / closed hat
    if (inBar % 2 === 1 && this.whiteNoise) {
      const swing = 0.014;
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoise;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 8200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(inBar % 4 === 3 ? 0.09 : 0.055, t + swing);
      g.gain.exponentialRampToValueAtTime(0.001, t + swing + 0.04);
      src.connect(hp);
      hp.connect(g);
      g.connect(out);
      src.start(t + swing);
      src.stop(t + swing + 0.05);
    }

    // Subtle deep sub-bass groove note
    if (inBar === 0 || inBar === 6 || inBar === 10) {
      const notes = [55.0, 65.41, 49.0, 61.74]; // A1, C2, G1, B1
      const freq = notes[Math.floor(step / 8) % notes.length];
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      g.gain.setValueAtTime(0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.36);
    }
  }

  private duckAmbient(durationSec = 2.0): void {
    if (!this.ctx || !this.musicBus || this.audioMode !== 'hype') return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(0.14, t, 0.04);
    if (this.duckTimeout !== null) window.clearTimeout(this.duckTimeout);
    this.duckTimeout = window.setTimeout(() => {
      if (this.ctx && this.musicBus && this.audioMode === 'hype') {
        this.musicBus.gain.setTargetAtTime(0.48, this.ctx.currentTime, 0.35);
      }
    }, durationSec * 1000);
  }

  /**
   * Physical layered striker smack (carbon transient + resonant body thud + arena slap).
   */
  public playPaddleHit(speedRatio: number, isFire: boolean): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPaddleSfxTime < 65) return;
    this.lastPaddleSfxTime = nowMs;

    const t = this.ctx.currentTime;
    const s = Math.max(0.22, Math.min(1, speedRatio));
    const jitter = 0.93 + Math.random() * 0.14; // human organic variation

    // Layer 1: Tight composite body thud (like real leather/rubber ball on armored pad)
    const body = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime((115 + s * 65) * jitter, t);
    body.frequency.exponentialRampToValueAtTime(38, t + (isFire ? 0.18 : 0.085));
    bg.gain.setValueAtTime((0.55 + s * 0.38), t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + (isFire ? 0.2 : 0.095));
    body.connect(bg);
    bg.connect(this.sfxBus);
    body.start(t);
    body.stop(t + 0.22);

    // Layer 2: Crisp physical slap transient (filtered noise snap)
    if (this.pinkNoise) {
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.pinkNoise;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((1350 + s * 1100) * jitter, t);
      bp.Q.value = 1.6;
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.45 + s * 0.42, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
      snap.connect(bp);
      bp.connect(sg);
      sg.connect(this.sfxBus);
      if (this.reverbSend) sg.connect(this.reverbSend);
      snap.start(t);
      snap.stop(t + 0.055);
    }

    // Layer 3: Fire ignition roar + crackling flame tail
    if (isFire && this.brownNoise && this.whiteNoise) {
      const whoosh = this.ctx.createBufferSource();
      whoosh.buffer = this.brownNoise;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, t);
      lp.frequency.exponentialRampToValueAtTime(220, t + 0.42);
      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.75, t);
      wg.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      whoosh.connect(lp);
      lp.connect(wg);
      wg.connect(this.sfxBus);
      if (this.reverbSend) wg.connect(this.reverbSend);
      whoosh.start(t);
      whoosh.stop(t + 0.48);
    }
  }

  /**
   * Realistic tempered-glass / acrylic rail clack (zero electronic beep!).
   */
  public playWallHit(speedRatio: number): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastWallSfxTime < 55) return;
    this.lastWallSfxTime = nowMs;

    const t = this.ctx.currentTime;
    const s = Math.max(0.15, Math.min(1, speedRatio));
    const jitter = 0.9 + Math.random() * 0.2;

    if (this.pinkNoise) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkNoise;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950 * jitter, t);
      bp.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.42 * s, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.042);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      if (this.reverbSend) g.connect(this.reverbSend);
      src.start(t);
      src.stop(t + 0.05);
    }

    // Damped low rail resonance
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(220 * jitter, t);
    thud.frequency.exponentialRampToValueAtTime(92, t + 0.04);
    tg.gain.setValueAtTime(0.16 * s, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    thud.connect(tg);
    tg.connect(this.sfxBus);
    thud.start(t);
    thud.stop(t + 0.05);
  }

  /**
   * Turbine air-rush Dash sound.
   */
  public playDash(): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled || !this.pinkNoise) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, t);
    bp.frequency.exponentialRampToValueAtTime(1800, t + 0.09);
    bp.frequency.exponentialRampToValueAtTime(340, t + 0.24);
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    if (this.reverbSend) g.connect(this.reverbSend);
    src.start(t);
    src.stop(t + 0.26);
  }

  /**
   * Authentic stadium referee trill whistle (FM modulated air pipe + arena echo!).
   */
  public playWhistle(isLong = false): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    const dur = isLong ? 0.56 : 0.22;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2680, t);
    osc.frequency.linearRampToValueAtTime(2860, t + 0.04);

    // Classic pea-whistle trill modulation
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 34;
    lfoGain.gain.value = 125;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.025);
    g.gain.setValueAtTime(0.16, t + dur - 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(g);
    g.connect(this.sfxBus);
    if (this.reverbSend) g.connect(this.reverbSend);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.02);
    lfo.stop(t + dur + 0.02);
  }

  public playPowerUp(
    kind: 'fire' | 'ice' | 'mega' | 'multiball' | 'lightning' | 'wall' | 'slowmo' | 'curve',
  ): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    if ((kind === 'ice' || kind === 'lightning' || kind === 'slowmo') && this.whiteNoise) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoise;
      const filter = this.ctx.createBiquadFilter();
      filter.type = kind === 'lightning' ? 'bandpass' : kind === 'slowmo' ? 'lowpass' : 'highpass';
      filter.frequency.setValueAtTime(
        kind === 'lightning' ? 2600 : kind === 'slowmo' ? 1800 : 4200,
        t,
      );
      if (kind === 'lightning') filter.frequency.exponentialRampToValueAtTime(6200, t + 0.16);
      if (kind === 'slowmo') filter.frequency.exponentialRampToValueAtTime(220, t + 0.45);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(kind === 'lightning' ? 0.34 : 0.3, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'slowmo' ? 0.48 : 0.28));
      src.connect(filter);
      filter.connect(ng);
      ng.connect(this.sfxBus);
      if (this.reverbSend) ng.connect(this.reverbSend);
      src.start(t);
      src.stop(t + 0.5);
    }

    const chord =
      kind === 'fire'
        ? [220, 329.63, 440]
        : kind === 'ice'
          ? [659.25, 987.77, 1318.5]
          : kind === 'mega'
            ? [196, 293.66, 392]
            : kind === 'lightning'
              ? [440, 659.25, 880, 1174.66]
              : kind === 'wall'
                ? [261.63, 392, 523.25]
                : kind === 'slowmo'
                  ? [293.66, 220, 146.83]
                  : kind === 'curve'
                    ? [587.33, 880, 1174.66]
                    : [523.25, 659.25, 783.99];
    chord.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      const st = t + i * (kind === 'slowmo' ? 0.065 : 0.036);
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.18, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + (kind === 'slowmo' ? 0.42 : 0.3));
      osc.connect(g);
      g.connect(this.sfxBus!);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(st);
      osc.stop(st + 0.44);
    });
  }

  public playNearMiss(): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    // Metallic goalpost clang
    for (const [f, d] of [[760, 0.24], [1520, 0.14]] as Array<[number, number]>) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, t + d);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      osc.connect(g);
      g.connect(this.sfxBus);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + d + 0.02);
    }
    // Brief crowd gasp "Ooh!"
    if (this.pinkNoise) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.pinkNoise;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(620, t + 0.04);
      bp.frequency.exponentialRampToValueAtTime(420, t + 0.55);
      bp.Q.value = 1.6;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.01, t + 0.04);
      ng.gain.linearRampToValueAtTime(0.28, t + 0.16);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxBus);
      if (this.reverbSend) ng.connect(this.reverbSend);
      n.start(t + 0.04);
      n.stop(t + 0.65);
    }
  }

  public playCupFanfare(): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    const notes = [293.66, 369.99, 440, 587.33]; // D major fanfare
    notes.forEach((f, idx) => {
      const st = t + idx * 0.13;
      for (const det of [-5, 5]) {
        const osc = this.ctx!.createOscillator();
        const lp = this.ctx!.createBiquadFilter();
        const g = this.ctx!.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, st);
        osc.detune.value = det;
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(900, st);
        lp.frequency.linearRampToValueAtTime(1850, st + 0.12);
        lp.frequency.exponentialRampToValueAtTime(600, st + 0.85);
        g.gain.setValueAtTime(0.001, st);
        g.gain.linearRampToValueAtTime(0.11, st + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.9);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.sfxBus!);
        if (this.reverbSend) g.connect(this.reverbSend);
        osc.start(st);
        osc.stop(st + 0.95);
      }
    });
  }

  public playSuperShot(): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    // Deep stadium shockwave drop
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.42);
    sg.gain.setValueAtTime(0.85, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    sub.connect(sg);
    sg.connect(this.sfxBus);
    if (this.reverbSend) sg.connect(this.reverbSend);
    sub.start(t);
    sub.stop(t + 0.5);

    // Explosive air whoosh
    if (this.pinkNoise) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.pinkNoise;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, t);
      bp.frequency.exponentialRampToValueAtTime(380, t + 0.36);
      bp.Q.value = 0.9;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.5, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxBus);
      if (this.reverbSend) ng.connect(this.reverbSend);
      n.start(t);
      n.stop(t + 0.4);
    }
  }

  public playShieldBlock(): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    const freqs = [310, 620, 930];
    freqs.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.22);
      g.gain.setValueAtTime(0.26 / (idx + 1), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(g);
      g.connect(this.sfxBus!);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  /**
   * Stadium Goal Celebration: Sub boom + warm brass arena horn + swelling crowd roar!
   */
  public playGoal(isPlayerScore: boolean): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    this.duckAmbient(2.2);
    const t = this.ctx.currentTime;

    // 1. Massive arena sub-drop impact
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.55);
    sg.gain.setValueAtTime(0.85, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
    sub.connect(sg);
    sg.connect(this.sfxBus);
    sub.start(t);
    sub.stop(t + 0.65);

    // 2. Warm detuned brass stadium foghorn (with subtle breathing filter sweep)
    if (isPlayerScore) {
      const hornNotes = [146.83, 220.0, 293.66]; // D power chord
      for (const f of hornNotes) {
        for (const det of [-6, 6]) {
          const osc = this.ctx.createOscillator();
          const lp = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f, t);
          osc.detune.value = det;
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(480, t);
          lp.frequency.linearRampToValueAtTime(1320, t + 0.25);
          lp.frequency.exponentialRampToValueAtTime(420, t + 1.25);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.11, t + 0.08);
          g.gain.setValueAtTime(0.09, t + 0.85);
          g.gain.exponentialRampToValueAtTime(0.001, t + 1.32);
          osc.connect(lp);
          lp.connect(g);
          g.connect(this.sfxBus);
          if (this.reverbSend) g.connect(this.reverbSend);
          osc.start(t);
          osc.stop(t + 1.36);
        }
      }
    } else {
      // Short groan horn when conceding
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(155, t);
      osc.frequency.linearRampToValueAtTime(118, t + 0.65);
      lp.type = 'lowpass';
      lp.frequency.value = 540;
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxBus);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 0.72);
    }

    // 3. Multi-layered roaring stadium crowd eruption!
    if (this.pinkNoise) {
      const roar = this.ctx.createBufferSource();
      roar.buffer = this.pinkNoise;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(750, t);
      bp.frequency.linearRampToValueAtTime(1280, t + 0.35);
      bp.frequency.exponentialRampToValueAtTime(480, t + 1.8);
      bp.Q.value = 0.65;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.01, t);
      ng.gain.linearRampToValueAtTime(isPlayerScore ? 0.68 : 0.34, t + 0.16);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
      roar.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxBus);
      if (this.reverbSend) ng.connect(this.reverbSend);
      roar.start(t);
      roar.stop(t + 1.95);
    }
  }

  public playCoin(): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    [1318.5, 1975.5].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      const st = t + i * 0.055;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.22, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.25);
      osc.connect(g);
      g.connect(this.sfxBus!);
      osc.start(st);
      osc.stop(st + 0.26);
    });
  }

  public playCountdownTick(isGo: boolean): void {
    if (isGo) {
      this.playWhistle(false);
      return;
    }
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.09);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.sfxBus);
    if (this.reverbSend) g.connect(this.reverbSend);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playVictory(didWin: boolean): void {
    this.playWhistle(true);
    if (didWin) {
      this.playGoal(true);
    }
  }

  public playClick(): void {
    if (!this.ctx || !this.sfxBus || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.03);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  public dispose(): void {
    if (this.beatTimer !== null) {
      window.clearInterval(this.beatTimer);
      this.beatTimer = null;
    }
    if (this.duckTimeout !== null) {
      window.clearTimeout(this.duckTimeout);
      this.duckTimeout = null;
    }
    if (this.crowdSource) {
      try {
        this.crowdSource.stop();
      } catch {
        // Already stopped.
      }
      this.crowdSource = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
