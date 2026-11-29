import { CONFIG } from '../config';

/**
 * Optional local ambient track. Files in src/assets/audio are discovered at
 * build time: when none exists the glob is empty, so nothing is fetched and no
 * missing-file error can occur. A quiet procedural ambience (drone, wind,
 * ember crackle) is synthesised instead so the sound toggle always works.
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
  private crackleTimer = 0;
  private lastCutoff = CONFIG.audio.lowpassOpen;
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
    this.filter.Q.value = 0.7;
    this.filter.frequency.value = CONFIG.audio.lowpassOpen;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.filter.connect(this.master).connect(ctx.destination);

    if (TRACK_URL) {
      try {
        const res = await fetch(TRACK_URL);
        const buf = await ctx.decodeAudioData(await res.arrayBuffer());
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(this.filter);
        src.start();
        return;
      } catch (err) {
        console.warn('[OBSIDIAN] ambient track could not be decoded, using synthesised ambience', err);
      }
    }
    this.buildSynth(ctx);
  }

  private noiseBuffer(ctx: AudioContext, seconds: number) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      // brown-ish noise for a soft, low wind bed
      b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = b * 3.5;
    }
    return buf;
  }

  private buildSynth(ctx: AudioContext) {
    const bus = ctx.createGain();
    bus.gain.value = 0.9;
    bus.connect(this.filter);

    // low drone: root + fifth + octave, slowly beating
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 340;
    droneFilter.connect(bus);
    [
      [55, 'sine', 0.16],
      [82.41, 'sine', 0.07],
      [110.3, 'triangle', 0.035],
      [164.6, 'sine', 0.018],
    ].forEach(([freq, type, gain], i) => {
      const osc = ctx.createOscillator();
      osc.type = type as OscillatorType;
      osc.frequency.value = freq as number;
      osc.detune.value = (i - 1.5) * 3;
      const g = ctx.createGain();
      g.gain.value = gain as number;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05 + i * 0.023;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = (gain as number) * 0.45;
      lfo.connect(lfoGain).connect(g.gain);
      osc.connect(g).connect(droneFilter);
      osc.start();
      lfo.start();
    });

    // wind: filtered noise with a slowly sweeping band
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer(ctx, 4);
    wind.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 420;
    band.Q.value = 0.55;
    const sweep = ctx.createOscillator();
    sweep.frequency.value = 0.035;
    const sweepGain = ctx.createGain();
    sweepGain.gain.value = 240;
    sweep.connect(sweepGain).connect(band.frequency);
    const windGain = ctx.createGain();
    windGain.gain.value = 0.22;
    wind.connect(band).connect(windGain).connect(bus);
    wind.start();
    sweep.start();

    // sparse ember crackles
    const crackleBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate);
    const cd = crackleBuf.getChannelData(0);
    for (let i = 0; i < cd.length; i++) cd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / cd.length, 6);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    hp.connect(bus);
    const crackle = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const s = ctx.createBufferSource();
      s.buffer = crackleBuf;
      s.playbackRate.value = 0.6 + Math.random() * 1.2;
      const g = ctx.createGain();
      g.gain.value = 0.015 + Math.random() * 0.04;
      s.connect(g).connect(hp);
      s.start();
    };
    const schedule = () => {
      crackle();
      if (Math.random() < 0.3) setTimeout(crackle, 40 + Math.random() * 80);
      this.crackleTimer = window.setTimeout(schedule, 180 + Math.random() * 1400);
    };
    schedule();
  }

  /** Toggle sound; returns the new enabled state. Must run in a user gesture. */
  async toggle(): Promise<boolean> {
    this.enabled = !this.enabled;
    const A = CONFIG.audio;
    if (this.enabled) {
      if (!this.ctx) await this.init();
      const ctx = this.ctx!;
      if (ctx.state === 'suspended') await ctx.resume();
      const g = this.master.gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(g.value, ctx.currentTime);
      g.linearRampToValueAtTime(A.volume, ctx.currentTime + A.fadeIn);
    } else if (this.ctx) {
      const ctx = this.ctx;
      const g = this.master.gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(g.value, ctx.currentTime);
      g.linearRampToValueAtTime(0, ctx.currentTime + A.fadeOut);
      const stamp = ctx.currentTime;
      window.setTimeout(() => {
        // only suspend if nobody re-enabled sound during the fade
        if (!this.enabled && this.ctx && this.ctx.currentTime >= stamp) this.ctx.suspend();
      }, A.fadeOut * 1000 + 80);
    }
    return this.enabled;
  }

  /** Map the transformation progress to a low-pass sweep (exponential in frequency). */
  setTransform(progress: number) {
    if (!this.ctx || !this.enabled) return;
    const A = CONFIG.audio;
    const cutoff = A.lowpassOpen * Math.pow(A.lowpassHover / A.lowpassOpen, progress);
    if (Math.abs(cutoff - this.lastCutoff) / this.lastCutoff < 0.01) return;
    this.lastCutoff = cutoff;
    this.filter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.06);
  }

  dispose() {
    clearTimeout(this.crackleTimer);
    this.ctx?.close();
  }
}
