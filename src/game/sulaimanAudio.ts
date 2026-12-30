/**
 * Spatial Web Audio cavern engine for Stage 3 «Солнечный луч».
 * Features:
 * - Stereo-panned monster footsteps, breathing, roars & rock clatters relative to player yaw
 * - Periodic cave water drips with echo shimmer
 * - Dynamic cave wind gusts that genuinely MASK gameplay sounds (ambientMaskLevel 0..1)
 * - Scary moment foley (stone breath, beam face chord, dark eye thrum, echo footsteps)
 */
export class SulaimanAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private lastCreakMs = 0;
  private dripTimer = 2.0;
  private windPhase = 0;
  private maskLevel = 0;

  public get ambientMaskLevel(): number {
    return this.maskLevel;
  }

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

        // Shared 2-second white noise buffer for wind, breath, snuff & drips
        const len = this.ctx.sampleRate * 2;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

        // Continuous subtle cave wind loop that swells periodically to mask player noise
        const windSrc = this.ctx.createBufferSource();
        windSrc.buffer = this.noiseBuf;
        windSrc.loop = true;
        this.windFilter = this.ctx.createBiquadFilter();
        this.windFilter.type = 'bandpass';
        this.windFilter.frequency.value = 185;
        this.windFilter.Q.value = 0.9;
        this.windGain = this.ctx.createGain();
        this.windGain.gain.value = 0.015;
        windSrc.connect(this.windFilter);
        this.windFilter.connect(this.windGain);
        this.windGain.connect(this.masterGain);
        windSrc.start();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Compute stereo pan (-1 left .. +1 right) relative to player facing yaw */
  private computePan(
    sx: number,
    sz: number,
    px: number,
    pz: number,
    playerYaw: number
  ): number {
    const dx = sx - px;
    const dz = sz - pz;
    const d = Math.hypot(dx, dz) || 1;
    // Right vector in Three.js camera facing yaw
    const rx = Math.cos(playerYaw);
    const rz = -Math.sin(playerYaw);
    return Math.max(-0.95, Math.min(0.95, (dx * rx + dz * rz) / d));
  }

  private createPanner(pan: number): AudioNode | null {
    if (!this.ctx || !this.masterGain) return null;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const sp = this.ctx.createStereoPanner();
      sp.pan.value = pan;
      sp.connect(this.masterGain);
      return sp;
    }
    return this.masterGain;
  }

  /** Update cave wind gusts & water drips every frame; returns current mask level (0..1) */
  public updateAmbient(dt: number, active: boolean): number {
    if (!active || this.muted || !this.ctx || !this.windGain || !this.windFilter) {
      this.maskLevel = 0;
      return 0;
    }
    this.windPhase += dt;
    // Periodic wind gust swells roughly every 17 seconds
    const rawGust = Math.sin(this.windPhase * 0.36) * 0.5 + 0.5;
    const gust = Math.pow(Math.max(0, rawGust - 0.35) / 0.65, 2.2);
    this.maskLevel = Math.min(0.72, gust * 0.72);

    const now = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(0.014 + gust * 0.145, now, 0.25);
    this.windFilter.frequency.setTargetAtTime(165 + gust * 290, now, 0.3);

    // Random cave water drips with echo shimmer
    this.dripTimer -= dt;
    if (this.dripTimer <= 0) {
      this.dripTimer = 1.6 + Math.random() * 3.4;
      this.playWaterDrip((Math.random() - 0.5) * 1.4);
      // Loud drip gives a brief tiny mask pulse
      this.maskLevel = Math.max(this.maskLevel, 0.22);
    }
    return this.maskLevel;
  }

  public playWaterDrip(pan = 0): void {
    const ctx = this.unlock();
    const out = this.createPanner(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const base = 1150 + Math.random() * 780;
    for (const [delay, amp] of [
      [0, 0.085],
      [0.24, 0.028],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * 0.72, now + delay);
      osc.frequency.exponentialRampToValueAtTime(base * 1.48, now + delay + 0.055);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(amp, now + delay + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.12);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + delay);
      osc.stop(now + delay + 0.14);
    }
  }

  public playBronzeCreak(intensity: number): void {
    const ctx = this.unlock();
    if (!ctx || !this.masterGain) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCreakMs < 82) return;
    this.lastCreakMs = nowMs;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const baseFreq = 115 + intensity * 145 + (Math.random() - 0.5) * 28;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.linearRampToValueAtTime(baseFreq * 0.78, now + 0.17);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(500 + intensity * 440, now);
    filter.Q.value = 5.2;
    const vol = Math.min(0.3, 0.08 + intensity * 0.2);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playPlayerStep(crouching: boolean, sprinting: boolean): void {
    const ctx = this.unlock();
    if (!ctx || !this.masterGain || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = sprinting ? 520 : crouching ? 220 : 340;
    const gain = ctx.createGain();
    const vol = crouching ? 0.022 : sprinting ? 0.13 : 0.068;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.6, 0.12);
  }

  public playEchoFootstep(pan = 0, stepIndex = 1): void {
    const ctx = this.unlock();
    const out = this.createPanner(pan);
    if (!ctx || !out || !this.noiseBuf) return;
    const now = ctx.currentTime;
    // Escalating dry cave footsteps right behind the player so they instinctively spin around
    const scale = stepIndex >= 3 ? 1.48 : stepIndex === 2 ? 1.22 : 1.0;
    for (const [delay, baseVol] of [
      [0, 0.34],
      [0.19, 0.14],
    ]) {
      const vol = Math.min(0.62, baseVol * scale);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340 + stepIndex * 55;
      filter.Q.value = 2.0;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(vol, now + delay + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.16);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now + delay, Math.random() * 0.45, 0.19);
    }
    // Subtle heel crunch sub-thump on the primary phantom step
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(118, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    tGain.gain.setValueAtTime(0.0001, now);
    tGain.gain.linearRampToValueAtTime(Math.min(0.32, 0.18 * scale), now + 0.01);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    thump.connect(tGain);
    tGain.connect(out);
    thump.start(now);
    thump.stop(now + 0.15);
  }

  public playDooFootstep(
    sx: number,
    sz: number,
    px: number,
    pz: number,
    playerYaw: number
  ): void {
    const ctx = this.unlock();
    const dist = Math.hypot(sx - px, sz - pz);
    const out = this.createPanner(this.computePan(sx, sz, px, pz, playerYaw));
    if (!ctx || !out) return;
    const prox = Math.max(0.05, 1 - dist / 28);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(76, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.28);
    const vol = Math.min(0.48, prox * prox * 0.52);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playDooBreath(
    sx: number,
    sz: number,
    px: number,
    pz: number,
    playerYaw: number
  ): void {
    const ctx = this.unlock();
    const dist = Math.hypot(sx - px, sz - pz);
    const out = this.createPanner(this.computePan(sx, sz, px, pz, playerYaw));
    if (!ctx || !out || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.linearRampToValueAtTime(140, now + 0.72);
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    const vol = Math.min(0.36, Math.max(0.1, (1 - dist / 15) * 0.38));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.76);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now, 0, 0.8);
  }

  public playDooRoar(
    sx: number,
    sz: number,
    px: number,
    pz: number,
    playerYaw: number
  ): void {
    const ctx = this.unlock();
    const dist = Math.hypot(sx - px, sz - pz);
    const out = this.createPanner(this.computePan(sx, sz, px, pz, playerYaw));
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(86, now);
    osc.frequency.linearRampToValueAtTime(48, now + 0.8);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, now);
    const prox = Math.max(0.25, 1 - dist / 30);
    const vol = Math.min(0.34, 0.12 + prox * 0.24);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.84);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.86);
  }

  public playRockClatter(
    sx: number,
    sz: number,
    px: number,
    pz: number,
    playerYaw: number
  ): void {
    const ctx = this.unlock();
    const out = this.createPanner(this.computePan(sx, sz, px, pz, playerYaw));
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    for (const [delay, freq, v] of [
      [0, 620, 0.24],
      [0.09, 490, 0.15],
      [0.19, 710, 0.09],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + delay);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + delay + 0.075);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(v, now + delay + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.09);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + delay);
      osc.stop(now + delay + 0.1);
    }
  }

  public playCandleToggle(on: boolean): void {
    const ctx = this.unlock();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = on ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(on ? 420 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 880 : 88, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playHeartbeat(intensity: number): void {
    const ctx = this.unlock();
    if (!ctx || !this.masterGain) return;
    const clamped = Math.max(0.08, Math.min(1, intensity));
    const now = ctx.currentTime;
    // Authentic low double-thump "lub-dub"
    for (const [delay, fStart, fEnd, mult] of [
      [0, 62, 34, 1.0],
      [0.19, 52, 29, 0.72],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fStart, now + delay);
      osc.frequency.exponentialRampToValueAtTime(fEnd, now + delay + 0.16);
      const peak = 0.14 + clamped * 0.36 * mult;
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(peak, now + delay + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.19);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.21);
    }
  }

  public playCatchLunge(): void {
    const ctx = this.unlock();
    if (!ctx || !this.masterGain || !this.noiseBuf) return;
    const now = ctx.currentTime;

    // 1) Deafening sub-bass slam
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(98, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.68);
    const subFilt = ctx.createBiquadFilter();
    subFilt.type = 'lowpass';
    subFilt.frequency.setValueAtTime(420, now);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.68, now + 0.014);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.74);
    sub.connect(subFilt);
    subFilt.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.76);

    // 2) Distorted screeching dissonant brass/metal shriek
    for (const freq of [138, 146.5, 293, 622]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.66, now + 0.62);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.7);
    }

    // 3) Violent close-range roar burst
    const roar = ctx.createBufferSource();
    roar.buffer = this.noiseBuf;
    const rf = ctx.createBiquadFilter();
    rf.type = 'bandpass';
    rf.frequency.setValueAtTime(920, now);
    rf.frequency.exponentialRampToValueAtTime(190, now + 0.64);
    rf.Q.value = 1.2;
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.0001, now);
    rg.gain.linearRampToValueAtTime(0.46, now + 0.016);
    rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
    roar.connect(rf);
    rf.connect(rg);
    rg.connect(this.masterGain);
    roar.start(now, 0, 0.72);
  }

  public playScareSting(kind: 'breathing_rock' | 'beam_face' | 'dark_eye' | 'neat_rock_pile'): void {
    const ctx = this.unlock();
    if (!ctx || !this.masterGain || !this.noiseBuf) return;
    const now = ctx.currentTime;

    if (kind === 'breathing_rock') {
      // Heavy close-range wet stone lung inhalation-exhalation wheeze
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(110, now);
      filter.frequency.linearRampToValueAtTime(290, now + 0.95);
      filter.frequency.linearRampToValueAtTime(92, now + 2.35);
      filter.Q.value = 2.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.34, now + 0.55);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.45);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now, 0, 2.0);
    } else if (kind === 'beam_face') {
      // Sharp dissonant shriek + sub punch when the sunbeam exposes the stone visage
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(84, now);
      sub.frequency.exponentialRampToValueAtTime(30, now + 0.55);
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(0.46, now + 0.014);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      sub.connect(sg);
      sg.connect(this.masterGain);
      sub.start(now);
      sub.stop(now + 0.65);

      for (const freq of [146.8, 155.6, 311.1, 659.2]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 980;
        filter.Q.value = 1.6;
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq * 0.94, now + 0.85);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 1.0);
      }
    } else if (kind === 'dark_eye') {
      // Heavy guttural sub-bass thrum + wet eyelid rasp opening in the black void
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(160, now);
      osc.frequency.setValueAtTime(54, now);
      osc.frequency.linearRampToValueAtTime(34, now + 1.85);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.46, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.0);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 2.05);

      const rasp = ctx.createBufferSource();
      rasp.buffer = this.noiseBuf;
      const rf = ctx.createBiquadFilter();
      rf.type = 'bandpass';
      rf.frequency.setValueAtTime(1400, now);
      rf.frequency.exponentialRampToValueAtTime(420, now + 0.35);
      rf.Q.value = 3.2;
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.0001, now);
      rg.gain.linearRampToValueAtTime(0.24, now + 0.04);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      rasp.connect(rf);
      rf.connect(rg);
      rg.connect(this.masterGain);
      rasp.start(now, 0.2, 0.46);
    } else {
      // Crisp eerie bone-pebble clack cascade as the neat cairn manifests beside player
      for (const [delay, freq, v] of [
        [0, 980, 0.26],
        [0.09, 760, 0.2],
        [0.18, 1120, 0.16],
      ]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + delay);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + delay + 0.06);
        gain.gain.setValueAtTime(0.0001, now + delay);
        gain.gain.linearRampToValueAtTime(v, now + delay + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.08);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + delay);
        osc.stop(now + delay + 0.09);
      }
    }
  }

  public playCrystalChime(): void {
    const ctx = this.unlock();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    for (const [freq, delay] of [
      [329.63, 0],
      [493.88, 0.12],
      [659.25, 0.28],
      [987.77, 0.45],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(0.2, now + delay + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 1.95);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + delay);
      osc.stop(now + delay + 2.0);
    }
  }

  public dispose(): void {
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.masterGain = null;
    this.windGain = null;
    this.windFilter = null;
  }
}
