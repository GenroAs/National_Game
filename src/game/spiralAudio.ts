import * as THREE from 'three';
import {
  AlbastySpiralMode,
  classifyAlbastyDistanceTrend,
  computeHeartbeatParams,
} from './spiralMath';

// Real Three.js PositionalAudio spatial sound engine designed for headphones.
// Wind blows from the exit archway; Albasty emits HRTF footsteps, dynamic whispers,
// rising approach cues, descending retreat sighs, and a distance-reactive heartbeat!
export class SpiralAudioEngine {
  private listener: THREE.AudioListener;
  private exitWind: THREE.PositionalAudio | null = null;
  private upperDraft: THREE.PositionalAudio | null = null;
  private albastyWhisper: THREE.PositionalAudio | null = null;
  private albastyWhisperFilter: BiquadFilterNode | null = null;
  private albastyPanner: PannerNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private tmpAlbastyPos = new THREE.Vector3();
  private started = false;
  private muted = false;

  private heartbeatAccum = 0;
  private combAccum = 0;
  private stepAccum = 0;
  private prevAlbastyDist = Number.NaN;
  private smoothedTrend = 0;
  private approachCueCooldown = 0;
  private retreatCueCooldown = 0;
  private hadCloseThreat = false;

  constructor(camera: THREE.Camera) {
    this.listener = new THREE.AudioListener();
    camera.add(this.listener);
    this.listener.setMasterVolume(1.0);
  }

  public unlockAndAttach(
    exitAnchor: THREE.Object3D,
    upperAnchor: THREE.Object3D,
    albastyAnchor: THREE.Object3D
  ): void {
    if (this.started) {
      const ctx = this.listener.context;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      return;
    }
    try {
      const ctx = this.listener.context;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      // Build seamless 3-second filtered brown-pink noise buffer
      const sampleRate = ctx.sampleRate;
      const len = Math.floor(sampleRate * 3.0);
      this.noiseBuffer = ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.045 * white) / 1.045;
        data[i] = Math.max(-1, Math.min(1, lastOut * 3.4));
      }

      // Dedicated HRTF spatial panner for Albasty's footsteps, comb, approach & retreat cues
      const aPanner = ctx.createPanner();
      aPanner.panningModel = 'HRTF';
      aPanner.distanceModel = 'inverse';
      aPanner.refDistance = 2.6;
      aPanner.maxDistance = 26;
      aPanner.rolloffFactor = 1.05;
      aPanner.connect(this.listener.getInput());
      this.albastyPanner = aPanner;

      // Primary PositionalAudio: cold night wind pulling toward the bottom exit
      const wind = new THREE.PositionalAudio(this.listener);
      wind.setBuffer(this.noiseBuffer);
      wind.setLoop(true);
      wind.setRefDistance(5.5);
      wind.setMaxDistance(90);
      wind.setRolloffFactor(0.45);
      wind.setDistanceModel('inverse');
      wind.setVolume(0.30);
      wind.panner.panningModel = 'HRTF';

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.4;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 160;
      lfo.connect(lfoGain);
      lfoGain.connect(windFilter.frequency);
      lfo.start();
      wind.setFilter(windFilter);
      exitAnchor.add(wind);
      wind.play();
      this.exitWind = wind;

      // Secondary subtle high draft from upper arrow-slits
      const draft = new THREE.PositionalAudio(this.listener);
      draft.setBuffer(this.noiseBuffer);
      draft.setLoop(true);
      draft.setRefDistance(3.0);
      draft.setMaxDistance(26);
      draft.setRolloffFactor(0.85);
      draft.setVolume(0.10);
      draft.panner.panningModel = 'HRTF';

      const draftFilter = ctx.createBiquadFilter();
      draftFilter.type = 'bandpass';
      draftFilter.frequency.value = 720;
      draftFilter.Q.value = 2.6;
      draft.setFilter(draftFilter);
      upperAnchor.add(draft);
      draft.play();
      this.upperDraft = draft;

      // Haunting PositionalAudio weeping / whispering anchored directly onto Albasty!
      const whisper = new THREE.PositionalAudio(this.listener);
      whisper.setBuffer(this.noiseBuffer);
      whisper.setLoop(true);
      whisper.setRefDistance(3.2);
      whisper.setMaxDistance(24);
      whisper.setRolloffFactor(0.9);
      whisper.setDistanceModel('inverse');
      whisper.panner.panningModel = 'HRTF';

      const wFilter = ctx.createBiquadFilter();
      wFilter.type = 'bandpass';
      wFilter.frequency.value = 980;
      wFilter.Q.value = 5.8;
      const wLfo = ctx.createOscillator();
      const wLfoGain = ctx.createGain();
      wLfo.frequency.value = 0.55;
      wLfoGain.gain.value = 380;
      wLfo.connect(wLfoGain);
      wLfoGain.connect(wFilter.frequency);
      wLfo.start();

      // Directly attached filter node (drives live frequency/Q + whisper.setVolume!)
      whisper.setFilter(wFilter);
      whisper.setVolume(0.5);
      albastyAnchor.add(whisper);
      whisper.play();
      this.albastyWhisper = whisper;
      this.albastyWhisperFilter = wFilter;

      this.listener.setMasterVolume(this.muted ? 0 : 1.0);
      this.started = true;
    } catch {
      // Headless or blocked audio context remains safely silent
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.listener.setMasterVolume(muted ? 0 : 1.0);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private syncAlbastyPanner(albastyAnchor?: THREE.Object3D): void {
    if (!this.albastyPanner || !albastyAnchor) return;
    albastyAnchor.getWorldPosition(this.tmpAlbastyPos);
    const ctx = this.listener.context;
    const now = ctx.currentTime;
    if (this.albastyPanner.positionX) {
      this.albastyPanner.positionX.setTargetAtTime(this.tmpAlbastyPos.x, now, 0.04);
      this.albastyPanner.positionY.setTargetAtTime(this.tmpAlbastyPos.y + 1.2, now, 0.04);
      this.albastyPanner.positionZ.setTargetAtTime(this.tmpAlbastyPos.z, now, 0.04);
    } else {
      this.albastyPanner.setPosition(
        this.tmpAlbastyPos.x,
        this.tmpAlbastyPos.y + 1.2,
        this.tmpAlbastyPos.z
      );
    }
  }

  public updateHorrorLoops(
    dt: number,
    albastyDist: number,
    albastyMode: AlbastySpiralMode,
    holdingBreath: boolean,
    albastyAnchor?: THREE.Object3D,
    breathPct = 100
  ): void {
    if (!this.started || !this.noiseBuffer || this.muted || albastyMode === 'screamer') return;

    this.syncAlbastyPanner(albastyAnchor);
    this.approachCueCooldown = Math.max(0, this.approachCueCooldown - dt);
    this.retreatCueCooldown = Math.max(0, this.retreatCueCooldown - dt);

    // Smooth approaching / receding distance velocity
    if (Number.isFinite(this.prevAlbastyDist) && dt > 0) {
      const rawVel = (albastyDist - this.prevAlbastyDist) / dt;
      this.smoothedTrend = this.smoothedTrend * 0.8 + rawVel * 0.2;
    }
    const trend = Number.isFinite(this.prevAlbastyDist)
      ? classifyAlbastyDistanceTrend(
          this.prevAlbastyDist,
          this.prevAlbastyDist + this.smoothedTrend * dt,
          dt
        )
      : 'steady';
    this.prevAlbastyDist = albastyDist;

    const prox18 = Math.max(0, Math.min(1, 1 - albastyDist / 18));

    // 1. Distance + breath-hold reactive heartbeat: races faster as Albasty closes in OR as you hold breath!
    const hb = computeHeartbeatParams(albastyDist, albastyMode, holdingBreath, breathPct);
    if (hb.active) {
      const interval = 60 / hb.bpm;
      this.heartbeatAccum += dt;
      if (this.heartbeatAccum >= interval) {
        this.heartbeatAccum = 0;
        this.playHeartbeat(hb.volume, hb.doubleBeatGap, hb.intensity);
      }
    } else {
      this.heartbeatAccum = 0;
    }

    // 2. Live whisper/weeping volume & tone shift — shrill & close approaching, hollow & muffled receding
    if (this.albastyWhisper && this.albastyWhisperFilter) {
      const ctx = this.listener.context;
      const now = ctx.currentTime;
      const approachBoost = trend === 'approaching' ? 1.25 : trend === 'receding' ? 0.68 : 1.0;
      const targetVol = Math.min(
        1.15,
        (albastyMode === 'chase' ? 1.05 : 0.35 + prox18 * 0.55) * approachBoost
      );
      this.albastyWhisper.setVolume(targetVol);
      const targetFreq =
        trend === 'approaching'
          ? 1120 + prox18 * 580
          : trend === 'receding'
            ? 560 + prox18 * 240
            : 880 + prox18 * 320;
      this.albastyWhisperFilter.frequency.setTargetAtTime(targetFreq, now, 0.12);
      this.albastyWhisperFilter.Q.setTargetAtTime(
        albastyMode === 'chase' ? 7.8 : trend === 'receding' ? 3.2 : 5.4,
        now,
        0.15
      );
    }

    // 3. Albasty's heavy spatial footsteps + shroud drag (speeds up when chasing or approaching!)
    if (albastyDist < 19 && albastyMode !== 'combing') {
      const stepCadence =
        albastyMode === 'chase' ? 0.27 : trend === 'approaching' ? 0.42 : 0.6;
      this.stepAccum += dt;
      if (this.stepAccum >= stepCadence) {
        this.stepAccum = 0;
        const vol =
          Math.max(0.1, Math.pow(prox18, 1.1)) *
          (albastyMode === 'chase' ? 0.72 : trend === 'approaching' ? 0.55 : 0.36);
        this.playAlbastyFootstep(vol, trend === 'approaching' || albastyMode === 'chase');
      }
    }

    // 4. Characteristic approaching dread cue (rising sub-swell + icy metallic inhale)
    if (albastyDist < 11.5) {
      this.hadCloseThreat = true;
    }
    if (
      trend === 'approaching' &&
      albastyDist < 13.5 &&
      albastyDist > 2.2 &&
      this.approachCueCooldown <= 0
    ) {
      this.approachCueCooldown = albastyMode === 'chase' ? 3.8 : 5.5;
      this.playApproachStinger(0.18 + prox18 * 0.32);
    }

    // 5. Characteristic receding relief/departure cue (descending hollow exhale as she moves away)
    if (
      this.hadCloseThreat &&
      trend === 'receding' &&
      albastyDist > 5.0 &&
      albastyDist < 16.5 &&
      this.retreatCueCooldown <= 0
    ) {
      this.retreatCueCooldown = 6.2;
      this.hadCloseThreat = false;
      this.playRetreatExhale(0.2 + prox18 * 0.26);
    }

    // 6. Metallic scraping comb strokes audible when Albasty patrols/combs close by
    if (albastyDist < 16 && (albastyMode === 'combing' || albastyMode === 'patrol')) {
      this.combAccum += dt;
      const strokeGap = albastyMode === 'combing' ? 1.05 : 2.1;
      if (this.combAccum >= strokeGap) {
        this.combAccum = 0;
        const prox = Math.max(0.08, 1 - albastyDist / 16);
        this.playCombScrape(prox * (albastyMode === 'combing' ? 0.44 : 0.26));
      }
    }
  }

  private playHeartbeat(vol: number, doubleBeatGap: number, intensity: number): void {
    const ctx = this.listener.context;
    const now = ctx.currentTime;
    const thump = (offset: number, freq: number, amp: number) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.13);
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(amp, now + offset + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      osc.connect(g);
      g.connect(this.listener.getInput());
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    };
    const startFreq = 68 + intensity * 24;
    thump(0, startFreq, vol);
    thump(doubleBeatGap, startFreq * 0.8, vol * 0.72);
  }

  private playAlbastyFootstep(vol: number, crispApproach: boolean): void {
    if (!this.noiseBuffer || !this.albastyPanner) return;
    const ctx = this.listener.context;
    const now = ctx.currentTime;

    // Low wet slap / heavy stone step
    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(crispApproach ? 112 : 82, now);
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.11);
    tg.gain.setValueAtTime(0.001, now);
    tg.gain.linearRampToValueAtTime(vol * 0.85, now + 0.008);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    thud.connect(tg);
    tg.connect(this.albastyPanner);
    thud.start(now);
    thud.stop(now + 0.14);

    // Trailing burial-shroud rustle
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = crispApproach ? 1450 : 620;
    f.Q.value = crispApproach ? 3.2 : 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol * 0.42, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(f);
    f.connect(g);
    g.connect(this.albastyPanner);
    src.start(now, Math.random() * 1.8, 0.25);
  }

  // Rising icy inhale + eerie low swell when Albasty closes in
  private playApproachStinger(vol: number): void {
    if (!this.noiseBuffer || !this.albastyPanner) return;
    const ctx = this.listener.context;
    const now = ctx.currentTime;

    const swell = ctx.createOscillator();
    const sf = ctx.createBiquadFilter();
    const sg = ctx.createGain();
    swell.type = 'sawtooth';
    swell.frequency.setValueAtTime(64, now);
    swell.frequency.exponentialRampToValueAtTime(118, now + 1.05);
    sf.type = 'lowpass';
    sf.frequency.setValueAtTime(220, now);
    sf.frequency.exponentialRampToValueAtTime(920, now + 0.95);
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(vol * 0.42, now + 0.85);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    swell.connect(sf);
    sf.connect(sg);
    sg.connect(this.albastyPanner);
    swell.start(now);
    swell.stop(now + 1.4);

    // Sharp eerie upward breath whisper
    const breath = ctx.createBufferSource();
    breath.buffer = this.noiseBuffer;
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.setValueAtTime(750, now);
    bf.frequency.exponentialRampToValueAtTime(2400, now + 0.92);
    bf.Q.value = 6.5;
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.001, now);
    bg.gain.linearRampToValueAtTime(vol * 0.55, now + 0.65);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    breath.connect(bf);
    bf.connect(bg);
    bg.connect(this.albastyPanner);
    breath.start(now, Math.random(), 1.2);
  }

  // Descending hollow sigh & muffled fade when Albasty walks past and retreats
  private playRetreatExhale(vol: number): void {
    if (!this.noiseBuffer || !this.albastyPanner) return;
    const ctx = this.listener.context;
    const now = ctx.currentTime;

    const sigh = ctx.createBufferSource();
    sigh.buffer = this.noiseBuffer;
    const sf = ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.setValueAtTime(1450, now);
    sf.frequency.exponentialRampToValueAtTime(340, now + 1.35);
    sf.Q.value = 4.2;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(vol * 0.6, now + 0.14);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
    sigh.connect(sf);
    sf.connect(sg);
    sg.connect(this.albastyPanner);
    sigh.start(now, Math.random(), 1.5);

    const drop = ctx.createOscillator();
    const dg = ctx.createGain();
    drop.type = 'sine';
    drop.frequency.setValueAtTime(165, now);
    drop.frequency.exponentialRampToValueAtTime(52, now + 1.25);
    dg.gain.setValueAtTime(0.001, now);
    dg.gain.linearRampToValueAtTime(vol * 0.25, now + 0.1);
    dg.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    drop.connect(dg);
    dg.connect(this.albastyPanner);
    drop.start(now);
    drop.stop(now + 1.4);
  }

  private playCombScrape(vol: number): void {
    if (!this.noiseBuffer) return;
    const ctx = this.listener.context;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(2400, now);
    f.frequency.linearRampToValueAtTime(1650, now + 0.34);
    f.Q.value = 9.0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(f);
    f.connect(g);
    g.connect(this.albastyPanner ?? this.listener.getInput());
    src.start(now, Math.random(), 0.42);
  }

  public playFootstep(surface: 'stone' | 'rotten', intensity: number): void {
    if (!this.started || !this.noiseBuffer || this.muted) return;
    const ctx = this.listener.context;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = surface === 'rotten' ? 'lowpass' : 'bandpass';
    filter.frequency.value = surface === 'rotten' ? 240 : 480 + Math.random() * 140;
    filter.Q.value = surface === 'rotten' ? 1.2 : 2.1;

    const gain = ctx.createGain();
    const vol = Math.min(0.45, Math.max(0.05, intensity * 0.3));
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (surface === 'rotten' ? 0.22 : 0.12));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.listener.getInput());
    src.start(now, Math.random() * 1.6, 0.25);

    if (surface === 'rotten') {
      const creak = ctx.createOscillator();
      const cg = ctx.createGain();
      creak.type = 'sawtooth';
      creak.frequency.setValueAtTime(145, now);
      creak.frequency.exponentialRampToValueAtTime(92, now + 0.18);
      cg.gain.setValueAtTime(0.001, now);
      cg.gain.linearRampToValueAtTime(0.075 * intensity, now + 0.03);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      const cf = ctx.createBiquadFilter();
      cf.type = 'bandpass';
      cf.frequency.value = 310;
      cf.Q.value = 5.5;
      creak.connect(cf);
      cf.connect(cg);
      cg.connect(this.listener.getInput());
      creak.start(now);
      creak.stop(now + 0.24);
    }
  }

  public playGasp(): void {
    if (!this.started || !this.noiseBuffer || this.muted) return;
    const ctx = this.listener.context;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(520, now);
    f.frequency.linearRampToValueAtTime(1180, now + 0.16);
    f.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.55, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(f);
    f.connect(g);
    g.connect(this.listener.getInput());
    src.start(now, Math.random(), 0.46);
  }

  public playBatteryPickup(): void {
    if (!this.started || this.muted) return;
    const ctx = this.listener.context;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.listener.getInput());
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.started || this.muted) return;
    const ctx = this.listener.context;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1240 : 820, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 380 : 220, now + 0.03);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.listener.getInput());
    osc.start(now);
    osc.stop(now + 0.05);
  }

  // TERRIFYING multi-layered jumpscare shriek when Albasty catches the player!
  public playScreamer(): void {
    if (!this.started || this.muted) return;
    const ctx = this.listener.context;
    const now = ctx.currentTime;

    // 1. Massive low-end horror slam
    const slam = ctx.createOscillator();
    const slamGain = ctx.createGain();
    slam.type = 'sawtooth';
    slam.frequency.setValueAtTime(140, now);
    slam.frequency.exponentialRampToValueAtTime(28, now + 0.9);
    slamGain.gain.setValueAtTime(0.75, now);
    slamGain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    slam.connect(slamGain);
    slamGain.connect(this.listener.getInput());
    slam.start(now);
    slam.stop(now + 1.2);

    // 2. Dissonant piercing banshee shriek chorus
    const shriekFreqs = [620, 685, 1190, 1740];
    shriekFreqs.forEach((base, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(base * 0.85, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.14);
      osc.frequency.linearRampToValueAtTime(base * 1.12, now + 0.55);
      osc.frequency.exponentialRampToValueAtTime(base * 0.48, now + 1.28);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1650 + i * 320;
      filter.Q.value = 2.6;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.32);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.listener.getInput());
      osc.start(now);
      osc.stop(now + 1.36);
    });

    // 3. Raw screaming static blast
    if (this.noiseBuffer) {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const nFilt = ctx.createBiquadFilter();
      nFilt.type = 'bandpass';
      nFilt.frequency.setValueAtTime(2200, now);
      nFilt.frequency.exponentialRampToValueAtTime(750, now + 1.2);
      nFilt.Q.value = 1.1;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.62, now + 0.025);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
      nSrc.connect(nFilt);
      nFilt.connect(nGain);
      nGain.connect(this.listener.getInput());
      nSrc.start(now, 0, 1.3);
    }
  }

  public dispose(): void {
    try {
      this.exitWind?.stop();
      this.exitWind?.disconnect();
      this.upperDraft?.stop();
      this.upperDraft?.disconnect();
      this.albastyWhisper?.stop();
      this.albastyWhisper?.disconnect();
      this.albastyPanner?.disconnect();
    } catch {
      // ignore
    }
    this.exitWind = null;
    this.upperDraft = null;
    this.albastyWhisper = null;
    this.albastyPanner = null;
    this.started = false;
  }
}
