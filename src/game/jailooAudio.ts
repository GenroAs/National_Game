/**
 * Spatial Web Audio engine for Stage 4 «Донеси огонь» (Part 1: nocturnal jailoo).
 * Features:
 * - Continuous mountain night wind sweeping across pasture grass
 * - Soft grass footsteps (walking, quiet crouch, sprinting)
 * - Periodic warm ember crackle ticks scaled by coal brightness
 * - Breath blowing whoosh when player looks down and holds E
 * - Distant stereo-panned guard dog bark guiding player from grandma's yurt ahead
 */
export class JailooAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private blowGain: GainNode | null = null;
  private muted = false;
  private windPhase = 0;
  private crackleTimer = 0.6;
  private barkTimer = 6.5;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.06);
    }
  }

  public unlock(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.9;
        this.masterGain.connect(this.ctx.destination);

        // Shared 2s white noise buffer
        const len = this.ctx.sampleRate * 2;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

        // Night mountain wind loop
        const windSrc = this.ctx.createBufferSource();
        windSrc.buffer = this.noiseBuf;
        windSrc.loop = true;
        this.windFilter = this.ctx.createBiquadFilter();
        this.windFilter.type = 'bandpass';
        this.windFilter.frequency.value = 260;
        this.windFilter.Q.value = 0.7;
        this.windGain = this.ctx.createGain();
        this.windGain.gain.value = 0.028;
        windSrc.connect(this.windFilter);
        this.windFilter.connect(this.windGain);
        this.windGain.connect(this.masterGain);
        windSrc.start();

        // Breath blow loop (faded up smoothly when blowing on the ember bowl)
        const blowSrc = this.ctx.createBufferSource();
        blowSrc.buffer = this.noiseBuf;
        blowSrc.loop = true;
        const blowFilter = this.ctx.createBiquadFilter();
        blowFilter.type = 'bandpass';
        blowFilter.frequency.value = 520;
        blowFilter.Q.value = 1.1;
        this.blowGain = this.ctx.createGain();
        this.blowGain.gain.value = 0;
        blowSrc.connect(blowFilter);
        blowFilter.connect(this.blowGain);
        this.blowGain.connect(this.masterGain);
        blowSrc.start();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createPanner(pan: number): AudioNode | null {
    if (!this.ctx || !this.masterGain) return null;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const sp = this.ctx.createStereoPanner();
      sp.pan.value = Math.max(-0.95, Math.min(0.95, pan));
      sp.connect(this.masterGain);
      return sp;
    }
    return this.masterGain;
  }

  /** Update wind gusts, ember crackling, breath blowing, and distant guiding dog barks */
  public updateAmbient(
    dt: number,
    active: boolean,
    ember: number,
    blowing: boolean,
    sprinting: boolean,
    goalPan: number
  ): number {
    if (!active || this.muted || !this.ctx || !this.windGain || !this.windFilter || !this.blowGain) {
      return 0;
    }
    this.windPhase += dt;
    const rawGust = Math.sin(this.windPhase * 0.34) * 0.5 + 0.5;
    const gust = Math.pow(Math.max(0, rawGust - 0.3) / 0.7, 2.0);
    const now = this.ctx.currentTime;

    this.windGain.gain.setTargetAtTime(0.025 + gust * 0.095 + (sprinting ? 0.05 : 0), now, 0.2);
    this.windFilter.frequency.setTargetAtTime(220 + gust * 280 + (sprinting ? 140 : 0), now, 0.22);
    this.blowGain.gain.setTargetAtTime(blowing ? 0.19 : 0, now, 0.08);

    // Warm ember crackle ticks
    if (ember > 0.08) {
      this.crackleTimer -= dt;
      if (this.crackleTimer <= 0) {
        this.crackleTimer = (blowing ? 0.14 : 0.45) + Math.random() * (blowing ? 0.22 : 1.15);
        this.playEmberCrackle(ember * (blowing ? 1.35 : 1.0));
      }
    }

    // Periodic distant dog bark guiding the player toward grandma's yurt
    this.barkTimer -= dt;
    if (this.barkTimer <= 0) {
      this.barkTimer = 11.5 + Math.random() * 8.5;
      this.playDistantDogBark(goalPan);
    }

    return gust;
  }

  public playGrassStep(quiet: boolean, sprinting: boolean): void {
    const ctx = this.unlock();
    if (!ctx || !this.masterGain || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = sprinting ? 980 : quiet ? 540 : 760;
    filter.Q.value = 1.25;
    const gain = ctx.createGain();
    const vol = quiet ? 0.026 : sprinting ? 0.14 : 0.072;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.022);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.6, 0.16);
  }

  public playEmberCrackle(strength: number): void {
    const ctx = this.unlock();
    if (!ctx || !this.masterGain || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1900 + Math.random() * 1400;
    const gain = ctx.createGain();
    const vol = Math.min(0.14, 0.03 + strength * 0.07);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.8, 0.05);
  }

  public playDistantDogBark(pan = 0): void {
    const ctx = this.unlock();
    const out = this.createPanner(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Soft hollow double-bark echoing far across the foggy pasture
    for (const delay of [0, 0.34]) {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240 + Math.random() * 25, now + delay);
      osc.frequency.exponentialRampToValueAtTime(145, now + delay + 0.16);
      filt.type = 'bandpass';
      filt.frequency.value = 390;
      filt.Q.value = 2.4;
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(0.058, now + delay + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.19);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(out);
      osc.start(now + delay);
      osc.stop(now + delay + 0.22);
    }
  }

  public playEmberOut(): void {
    const ctx = this.unlock();
    if (!ctx || !this.masterGain || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1200, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.85);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, 0, 0.95);
  }

  public dispose(): void {
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.masterGain = null;
    this.windGain = null;
    this.windFilter = null;
    this.blowGain = null;
  }
}
