import { TashFloorType } from './tashRabatMap';

/**
 * Procedural spatial Web Audio engine for Tash-Rabat (Stage 2):
 * - Wind ambience adapting to domed halls vs pit
 * - Kyrgyz komuz sparse plucked melodies (D minor / Dorian)
 * - Floor-aware footsteps (stone, gravel, earth) + behind-wall echoes
 * - Copper claw scrapes, closet creaks, well rope creaks, lamp snuff hisses
 * - Eerie Kyrgyz lullaby (for Cell 5 beshik scare) & whispered mimic echo
 */
export class TashRabatAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private muted: boolean;
  private komuzTimer = 6.5;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.72;
      master.connect(ctx.destination);

      // Continuous mountain steppe wind loop
      const bufLen = ctx.sampleRate * 3;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 185;
      filter.Q.value = 1.6;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.08;

      windSrc.connect(filter);
      filter.connect(windGain);
      windGain.connect(master);
      windSrc.start();

      this.ctx = ctx;
      this.masterGain = master;
      this.windGain = windGain;
    } catch {
      // ignore Web Audio restrictions
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
    }
  }

  public setWindLevel(target: number): void {
    if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.35);
    }
  }

  /** Tick ambient lonely Kyrgyz komuz motifs (sparse, never crowded) */
  public tickAmbience(dt: number, tense: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.komuzTimer -= dt;
    if (this.komuzTimer <= 0) {
      this.komuzTimer = tense ? 9 + Math.random() * 7 : 15 + Math.random() * 14;
      this.playKomuzPhrase(tense);
    }
  }

  private routePanned(node: AudioNode, panValue: number): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.createStereoPanner) {
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, panValue));
      node.connect(pan);
      pan.connect(this.masterGain);
    } else {
      node.connect(this.masterGain);
    }
  }

  /** Warm wooden plucked Kyrgyz komuz 3-string lute tone */
  public playKomuzNote(freq: number, delaySec = 0, vol = 0.09, pan = 0): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime + delaySec;

    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    harm.type = 'sawtooth';
    harm.frequency.setValueAtTime(freq * 2.0, t);

    const hGain = this.ctx.createGain();
    hGain.gain.value = 0.18;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(freq * 4.2, t);
    lp.frequency.exponentialRampToValueAtTime(freq * 1.15, t + 1.1);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 1.85);

    osc.connect(lp);
    harm.connect(hGain);
    hGain.connect(lp);
    lp.connect(gain);
    this.routePanned(gain, pan);

    osc.start(t);
    harm.start(t);
    osc.stop(t + 1.9);
    harm.stop(t + 1.9);
  }

  public playKomuzPhrase(tense: boolean): void {
    // Haunting Kyrgyz D Dorian / minor scale motifs
    const motifs = tense
      ? [
          [146.83, 220.0, 207.65, 146.83],
          [164.81, 146.83, 130.81],
        ]
      : [
          [146.83, 220.0, 261.63, 220.0],
          [196.0, 220.0, 174.61, 146.83],
          [146.83, 174.61, 220.0],
        ];
    const motif = motifs[Math.floor(Math.random() * motifs.length)];
    const pan = (Math.random() - 0.5) * 0.7;
    motif.forEach((f, i) => {
      this.playKomuzNote(f, i * (tense ? 0.42 : 0.62), tense ? 0.06 : 0.085, pan);
    });
  }

  /** Eerie distant Kyrgyz cradle lullaby for Cell 5 (beshik_lullaby scare) */
  public playBeshikLullaby(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const notes = [293.66, 329.63, 349.23, 329.63, 293.66, 261.63, 293.66];
    notes.forEach((f, idx) => {
      const t = this.ctx!.currentTime + idx * 0.72;
      const osc = this.ctx!.createOscillator();
      const vib = this.ctx!.createOscillator();
      const vibG = this.ctx!.createGain();
      const g = this.ctx!.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * (idx === 5 ? 0.985 : 1), t); // slightly detuned uncanny pitch
      vib.frequency.value = 4.6;
      vibG.gain.value = 3.2;
      vib.connect(vibG);
      vibG.connect(osc.frequency);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.065, t + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.68);

      osc.connect(g);
      this.routePanned(g, -0.35);
      osc.start(t);
      vib.start(t);
      osc.stop(t + 0.72);
      vib.stop(t + 0.72);
    });
  }

  public playFootstep(floor: TashFloorType, running: boolean, crouching: boolean, pan = 0): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = crouching ? 0.06 : running ? 0.24 : 0.14;

    if (floor === 'stone') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140 + Math.random() * 35, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.075);
      gain.gain.setValueAtTime(vol * 0.9, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      this.routePanned(gain, pan);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (floor === 'gravel') {
      const len = Math.floor(this.ctx.sampleRate * 0.11);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450 + Math.random() * 450;
      bp.Q.value = 0.8;
      const gain = this.ctx.createGain();
      gain.gain.value = vol * 0.85;
      src.connect(bp);
      bp.connect(gain);
      this.routePanned(gain, pan);
      src.start(now);
    } else {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92 + Math.random() * 20, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.095);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      this.routePanned(gain, pan);
      osc.start(now);
      osc.stop(now + 0.11);
    }
  }

  /** Muffled eerie footsteps echoing right behind the stone wall (extraStep is louder & closer!) */
  public playWallEchoStep(extraStep: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(extraStep ? 112 : 96, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.14);
    lp.type = 'lowpass';
    lp.frequency.value = extraStep ? 280 : 185;
    g.gain.setValueAtTime(extraStep ? 0.28 : 0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(lp);
    lp.connect(g);
    this.routePanned(g, extraStep ? 0.55 : 0.72);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playLampSnuff(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const len = Math.floor(this.ctx.sampleRate * 0.28);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1800;
    hp.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.value = 0.16;
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(this.ctx.currentTime);
  }

  /** Eerie distant formant whisper imitating the player's own voice */
  public playMimicWhisper(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 1.65);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.linearRampToValueAtTime(980, now + 0.55);
    bp.frequency.linearRampToValueAtTime(420, now + 1.5);
    bp.Q.value = 6.0;
    const g = this.ctx.createGain();
    g.gain.value = 0.18;
    src.connect(bp);
    bp.connect(g);
    this.routePanned(g, (Math.random() - 0.5) * 1.2);
    src.start(now);
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 920 : 620, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playShardPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const knock = this.ctx.createOscillator();
    const kg = this.ctx.createGain();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(210, now);
    knock.frequency.exponentialRampToValueAtTime(92, now + 0.09);
    kg.gain.setValueAtTime(0.24, now);
    kg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    knock.connect(kg);
    kg.connect(this.masterGain);
    knock.start(now);
    knock.stop(now + 0.13);
    this.playKomuzNote(293.66, 0.05, 0.14, 0);
  }

  public playRopeCreak(progress: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    const base = 105 + progress * 55 + Math.random() * 22;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 0.78, now + 0.16);
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 3.2;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playPitClimb(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.18);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playShardInsert(countInserted: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(128, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    tg.gain.setValueAtTime(0.32, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.24);

    const notes = [293.66, 329.63, 392.0, 440.0];
    const freq = notes[Math.min(notes.length - 1, Math.max(0, countInserted - 1))];
    this.playKomuzNote(freq, 0.08, 0.13, -0.15);
    this.playKomuzNote(freq * 1.5, 0.15, 0.1, 0.15);
  }

  public playDawnDoorOpen(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const groan = this.ctx.createOscillator();
    const gf = this.ctx.createBiquadFilter();
    const gg = this.ctx.createGain();
    groan.type = 'sawtooth';
    groan.frequency.setValueAtTime(72, now);
    groan.frequency.linearRampToValueAtTime(52, now + 1.9);
    gf.type = 'lowpass';
    gf.frequency.value = 180;
    gg.gain.setValueAtTime(0.001, now);
    gg.gain.linearRampToValueAtTime(0.16, now + 0.25);
    gg.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
    groan.connect(gf);
    gf.connect(gg);
    gg.connect(this.masterGain);
    groan.start(now);
    groan.stop(now + 2.2);

    [293.66, 369.99, 440.0, 587.33].forEach((f, i) => {
      this.playKomuzNote(f, 0.2 + i * 0.14, 0.11, (i - 1.5) * 0.25);
    });
  }

  public playClosetCreak(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(78, now + 0.22);
    filter.type = 'bandpass';
    filter.frequency.value = 390;
    filter.Q.value = 4.2;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playClawScrape(dist: number, panValue: number, intensity = 1): void {
    if (!this.ctx || !this.masterGain || this.muted || dist > 18) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.02, (1 - dist / 18) * 0.16 * intensity);
    const osc = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1650 + Math.random() * 550, now);
    osc.frequency.linearRampToValueAtTime(880 + Math.random() * 240, now + 0.24);
    bp.type = 'bandpass';
    bp.frequency.value = 2150;
    bp.Q.value = 5.2;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(bp);
    bp.connect(g);
    this.routePanned(g, panValue);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playHeartbeat(intensity: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.28, 0.08 + intensity * 0.2);
    [0, 0.16].forEach((offset, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 58 : 49, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.12);
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(idx === 0 ? vol : vol * 0.65, now + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.16);
    });
  }

  public playJezShriek(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [520, 775, 1180].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const bp = this.ctx!.createBiquadFilter();
      const g = this.ctx!.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.48, now + 0.9);
      bp.type = 'bandpass';
      bp.frequency.value = freq * 1.4;
      bp.Q.value = 3.2;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.24 : 0.11, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      osc.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 1.1);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
