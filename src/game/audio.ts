// Procedural Web Audio API sound engine for Burana Stage 1 (zero external audio files / 404s).

export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private whisperPanner: PannerNode | null = null;
  private whisperGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private started = false;
  private heartbeatAccum = 0;
  private komuzAccum = 3.5;

  public unlock(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for wind, footsteps, whispers, breath
      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 2.5;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.startWindBed();
      this.startWhisperBed();
      this.started = true;
    } catch {
      // Headless or blocked audio context should fail silently
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.06);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private startWindBed(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 260;
    filter.Q.value = 1.6;

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 130;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.14;

    src.connect(filter);
    filter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    src.start();
  }

  private startWhisperBed(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = 720;
    formant.Q.value = 6.5;

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.42;
    lfoGain.gain.value = 290;
    lfo.connect(lfoGain);
    lfoGain.connect(formant.frequency);
    lfo.start();

    this.whisperGain = this.ctx.createGain();
    this.whisperGain.gain.value = 0.0;

    if (this.ctx.createPanner) {
      this.whisperPanner = this.ctx.createPanner();
      this.whisperPanner.panningModel = 'HRTF';
      this.whisperPanner.distanceModel = 'inverse';
      this.whisperPanner.refDistance = 2.6;
      this.whisperPanner.maxDistance = 30;
      this.whisperPanner.rolloffFactor = 1.4;
      src.connect(formant);
      formant.connect(this.whisperGain);
      this.whisperGain.connect(this.whisperPanner);
      this.whisperPanner.connect(this.masterGain);
    } else {
      src.connect(formant);
      formant.connect(this.whisperGain);
      this.whisperGain.connect(this.masterGain);
    }

    src.start();
  }

  public updateSpatial(params: {
    dt: number;
    playerX: number;
    playerZ: number;
    playerYaw: number;
    albastyX: number;
    albastyZ: number;
    albastyActive: boolean;
    albastyState: string;
    suspicion: number;
    paused: boolean;
  }): void {
    if (!this.ctx || !this.started || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(params.paused ? 0.04 : 0.14, now, 0.15);
    }

    const listener = this.ctx.listener;
    if (listener.positionX) {
      listener.positionX.setValueAtTime(params.playerX, now);
      listener.positionY.setValueAtTime(1.65, now);
      listener.positionZ.setValueAtTime(params.playerZ, now);
      listener.forwardX.setValueAtTime(-Math.sin(params.playerYaw), now);
      listener.forwardY.setValueAtTime(0, now);
      listener.forwardZ.setValueAtTime(-Math.cos(params.playerYaw), now);
    }

    if (this.whisperPanner) {
      this.whisperPanner.positionX.setValueAtTime(params.albastyX, now);
      this.whisperPanner.positionY.setValueAtTime(1.55, now);
      this.whisperPanner.positionZ.setValueAtTime(params.albastyZ, now);
    }

    const dist = Math.hypot(params.albastyX - params.playerX, params.albastyZ - params.playerZ);
    if (this.whisperGain) {
      const targetWhisper =
        !params.albastyActive || params.paused
          ? 0
          : params.albastyState === 'combing'
            ? Math.max(0.02, (1 - dist / 24) * 0.24)
            : params.albastyState === 'chase'
              ? Math.max(0.06, (1 - dist / 26) * 0.36)
              : Math.max(0.01, (1 - dist / 22) * 0.14);
      this.whisperGain.gain.setTargetAtTime(targetWhisper, now, 0.18);
    }

    // Proximity heartbeat
    if (!params.paused && params.albastyActive) {
      const danger = Math.max(
        params.suspicion / 100,
        Math.max(0, 1 - dist / 14)
      );
      if (danger > 0.22) {
        const beatInterval = 1.05 - danger * 0.58; // faster as danger approaches
        this.heartbeatAccum += params.dt;
        if (this.heartbeatAccum >= beatInterval) {
          this.heartbeatAccum = 0;
          this.playHeartbeat(0.12 + danger * 0.28);
        }
      }
    }

    // Subtle atmospheric komuz notes when exploring peacefully
    if (!params.paused && params.suspicion < 45) {
      this.komuzAccum -= params.dt;
      if (this.komuzAccum <= 0) {
        this.komuzAccum = 7.5 + Math.random() * 8;
        this.playKomuzNote();
      }
    }
  }

  private playHeartbeat(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const t0 = this.ctx.currentTime;
    for (const [offset, freq, gainScale] of [
      [0, 56, 1.0],
      [0.16, 48, 0.72],
    ]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0 + offset);
      osc.frequency.exponentialRampToValueAtTime(28, t0 + offset + 0.12);

      gain.gain.setValueAtTime(0.001, t0 + offset);
      gain.gain.linearRampToValueAtTime(volume * gainScale, t0 + offset + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + offset + 0.16);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0 + offset);
      osc.stop(t0 + offset + 0.18);
    }
  }

  private playKomuzNote(): void {
    if (!this.ctx || !this.masterGain) return;
    // Traditional Kyrgyz minor-pentatonic tuning feel (D3, F3, G3, A3, C4, D4)
    const freqs = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66];
    const freq = freqs[Math.floor(Math.random() * freqs.length)];
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    harm.type = 'sine';
    harm.frequency.setValueAtTime(freq * 2.002, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 2.4);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.8);

    osc.connect(filter);
    harm.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    harm.start(now);
    osc.stop(now + 2.9);
    harm.stop(now + 2.9);
  }

  public playFootstep(surface: 'stone' | 'earth', intensity: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = surface === 'stone' ? 'bandpass' : 'lowpass';
    const baseFreq = surface === 'stone' ? 520 : 280;
    filter.frequency.value = baseFreq * (0.9 + Math.random() * 0.22);
    filter.Q.value = surface === 'stone' ? 1.8 : 0.9;

    const gain = this.ctx.createGain();
    const vol = Math.min(0.24, Math.max(0.025, intensity * 0.16));
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.4, 0.13);
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1280 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 420 : 260, now + 0.035);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playWardrobeCreak(entering: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(entering ? 190 : 140, now);
    osc.frequency.linearRampToValueAtTime(entering ? 115 : 220, now + 0.36);

    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 4.2;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  public playPickup(isHairStrand: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = isHairStrand ? [293.66, 369.99, 440.0, 587.33] : [440, 554.37];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.09;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(isHairStrand ? 0.16 : 0.1, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + (isHairStrand ? 1.2 : 0.38));
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + (isHairStrand ? 1.25 : 0.4));
    });
  }

  public playScareSting(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Dissonant eerie screech
    for (const freq of [520, 745, 1110]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.55);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.65);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1100;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, 0, 0.48);
  }

  public dispose(): void {
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.started = false;
  }
}
