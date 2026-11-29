import { CONFIG } from '../config';

/**
 * Optional local ambient track. Files in src/assets/audio are discovered at
 * build time: when none exists the glob is empty, so nothing is fetched and no
 * missing-file error can occur. A deep, spacious procedural ambience (pressure
 * drone, swell, distant tones and bubbles through a long synthetic reverb) is
 * used instead, so the sound toggle always works. Sound starts muted.
 */
const found = import.meta.glob('../assets/audio/ambient.{mp3,ogg,m4a,wav,webm}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
const TRACK_URL: string | null = Object.values(found)[0] ?? null;

export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private filter!: BiquadFilterNode;
  private timers: number[] = [];
  private lastCutoff = CONFIG.audio.lowpassOpen;
  private initPromise: Promise<void> | null = null;
  enabled = false;

  get hasTrack() {
    return TRACK_URL !== null;
  }

  private async init() {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = 0.8;
    this.filter.frequency.value = CONFIG.audio.lowpassOpen;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.filter.connect(this.master).connect(ctx.destination);

    if (TRACK_URL) {
      try {
        const res = await fetch(TRACK_URL);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await ctx.decodeAudioData(await res.arrayBuffer());
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(this.filter);
        src.start();
        return;
      } catch (err) {
        console.warn('[ABYSS] ambient track could not be loaded, using the synthesised ambience', err);
      }
    }
    this.buildSynth(ctx);
  }

  private noise(ctx: AudioContext, seconds: number, brown: boolean) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b = brown ? (b + 0.02 * w) / 1.02 : w;
        d[i] = brown ? b * 3.5 : w;
      }
    }
    return buf;
  }

  /** Long, dark synthetic hall: decaying stereo noise with a low-passed tail. */
  private reverb(ctx: AudioContext, seconds = 6.5) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += 0.12 * (Math.random() * 2 - 1 - lp);
        d[i] = lp * Math.pow(1 - t, 3.2) * 2.4;
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    return conv;
  }

  private buildSynth(ctx: AudioContext) {
    const dry = ctx.createGain();
    dry.gain.value = 0.75;
    dry.connect(this.filter);
    const verb = this.reverb(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    verb.connect(wet).connect(this.filter);
    const send = (node: AudioNode, amount: number) => {
      const g = ctx.createGain();
      g.gain.value = amount;
      node.connect(g).connect(verb);
    };

    // pressure drone: low partials beating slowly against each other
    const drone = ctx.createGain();
    drone.gain.value = 1;
    const droneLp = ctx.createBiquadFilter();
    droneLp.type = 'lowpass';
    droneLp.frequency.value = 260;
    drone.connect(droneLp).connect(dry);
    send(droneLp, 0.35);
    (
      [
        [41.2, 'sine', 0.2],
        [61.8, 'sine', 0.08],
        [82.6, 'triangle', 0.035],
        [123.5, 'sine', 0.016],
      ] as [number, OscillatorType, number][]
    ).forEach(([freq, type, gain], i) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = (i - 1.5) * 4;
      const g = ctx.createGain();
      g.gain.value = gain;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.04 + i * 0.017;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = gain * 0.5;
      lfo.connect(lfoGain).connect(g.gain);
      osc.connect(g).connect(drone);
      osc.start();
      lfo.start();
    });

    // swell: brown noise under a slowly breathing low-pass
    const swell = ctx.createBufferSource();
    swell.buffer = this.noise(ctx, 6, true);
    swell.loop = true;
    const swellLp = ctx.createBiquadFilter();
    swellLp.type = 'lowpass';
    swellLp.frequency.value = 360;
    swellLp.Q.value = 0.9;
    const breathe = ctx.createOscillator();
    breathe.frequency.value = 0.07;
    const breatheAmt = ctx.createGain();
    breatheAmt.gain.value = 190;
    breathe.connect(breatheAmt).connect(swellLp.frequency);
    const swellGain = ctx.createGain();
    swellGain.gain.value = 0.32;
    swell.connect(swellLp).connect(swellGain).connect(dry);
    send(swellGain, 0.3);
    swell.start();
    breathe.start();

    // distant tones: soft sine calls that bloom inside the reverb
    const call = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const base = [196, 233.1, 293.7, 349.2][Math.floor(Math.random() * 4)] * (Math.random() < 0.5 ? 0.5 : 1);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.linearRampToValueAtTime(base * (0.96 + Math.random() * 0.08), now + 4);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.03, now + 1.6);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 5.5);
      osc.connect(g);
      send(g, 1);
      const dryTap = ctx.createGain();
      dryTap.gain.value = 0.25;
      g.connect(dryTap).connect(dry);
      osc.start(now);
      osc.stop(now + 5.6);
    };

    // bubbles: tiny rising chirps, mostly in the reverb
    const bubble = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const f0 = 380 + Math.random() * 700;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * (1.6 + Math.random()), now + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.012 + Math.random() * 0.014, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      osc.connect(g).connect(pan);
      send(pan, 0.8);
      const tap = ctx.createGain();
      tap.gain.value = 0.4;
      pan.connect(tap).connect(dry);
      osc.start(now);
      osc.stop(now + 0.1);
    };

    const loop = (fn: () => void, min: number, max: number, burst = 0) => {
      const tick = () => {
        fn();
        for (let i = 0; i < burst; i++) if (Math.random() < 0.5) window.setTimeout(fn, 60 + Math.random() * 260);
        this.timers.push(window.setTimeout(tick, min + Math.random() * (max - min)));
      };
      this.timers.push(window.setTimeout(tick, min * 0.5));
    };
    loop(call, 7000, 16000);
    loop(bubble, 1800, 6500, 3);
  }

  /** Toggle sound; returns the new enabled state. Must run in a user gesture. */
  async toggle(): Promise<boolean> {
    this.enabled = !this.enabled;
    const A = CONFIG.audio;
    if (this.enabled) {
      this.initPromise ??= this.init();
      await this.initPromise;
      const ctx = this.ctx!;
      if (ctx.state === 'suspended') await ctx.resume();
      if (!this.enabled) return false; // toggled off again while starting
      const g = this.master.gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(g.value, ctx.currentTime);
      g.linearRampToValueAtTime(A.volume, ctx.currentTime + A.fadeIn);
    } else if (this.ctx && this.master) {
      const ctx = this.ctx;
      const g = this.master.gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(g.value, ctx.currentTime);
      g.linearRampToValueAtTime(0, ctx.currentTime + A.fadeOut);
      window.setTimeout(() => {
        // only suspend if nobody re-enabled sound during the fade
        if (!this.enabled && this.ctx && this.ctx.state === 'running') this.ctx.suspend();
      }, A.fadeOut * 1000 + 80);
    }
    return this.enabled;
  }

  /** Map the transformation progress to a low-pass sweep (exponential in frequency). */
  setTransform(progress: number) {
    if (!this.ctx || !this.enabled || !this.filter) return;
    const A = CONFIG.audio;
    const cutoff = A.lowpassOpen * Math.pow(A.lowpassHover / A.lowpassOpen, progress);
    if (Math.abs(cutoff - this.lastCutoff) / this.lastCutoff < 0.01) return;
    this.lastCutoff = cutoff;
    this.filter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.08);
  }

  dispose() {
    this.timers.forEach((t) => clearTimeout(t));
    this.ctx?.close();
  }
}
