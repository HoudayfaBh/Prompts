/** Ten strings, tuned. Every note is a plucked string computed on the spot. */
const NOTES = [73.42, 110, 146.83, 220, 293.66, 87.31, 130.81, 174.61, 261.63, 349.23]; // thumb..pinky, left then right: D minor

export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode; private wet!: ConvolverNode; private bed!: GainNode;
  private cache = new Map<number, AudioBuffer>();
  private last = 0;
  on = false;

  async toggle() {
    this.on = !this.on;
    if (this.on && !this.ctx) this.build();
    if (!this.ctx) return;
    if (this.on) await this.ctx.resume();
    this.out.gain.setTargetAtTime(this.on ? 0.85 : 0, this.ctx.currentTime, 0.35);
  }

  private build() {
    const c = (this.ctx = new AudioContext());
    this.out = c.createGain(); this.out.gain.value = 0;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6;
    this.out.connect(lim).connect(c.destination);
    this.wet = c.createConvolver();
    const len = c.sampleRate * 4.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.48 * t); d[i] = lp * Math.pow(1 - t, 3.2) * (i < 500 ? i / 500 : 1); } }
    this.wet.buffer = ir; const wg = c.createGain(); wg.gain.value = 0.55; this.wet.connect(wg).connect(this.out);
    // the room: two low strings, bowed so slowly they barely speak
    this.bed = c.createGain(); this.bed.gain.value = 0.05; this.bed.connect(this.out); this.bed.connect(this.wet);
    for (const [f, g] of [[36.71, 1], [55.1, 0.6], [73.6, 0.35], [110.3, 0.12]]) {
      const o = c.createOscillator(), a = c.createGain(), l = c.createOscillator(), lg = c.createGain();
      o.type = 'triangle'; o.frequency.value = f; a.gain.value = g * 0.6; l.frequency.value = 0.04 + g * 0.05; lg.gain.value = g * 0.3;
      l.connect(lg).connect(a.gain); o.connect(a).connect(this.bed); o.start(); l.start();
    }
    for (let i = 0; i < 10; i++) this.string(i);
  }

  private string(i: number) {
    let b = this.cache.get(i); if (b) return b;
    const c = this.ctx!, sr = c.sampleRate, f = NOTES[i] * 2, n = Math.floor(sr * 3.2), p = Math.round(sr / f), d = new Float32Array(n), line = new Float32Array(p);
    let lp = 0; for (let k = 0; k < p; k++) { lp += ((Math.random() * 2 - 1) - lp) * 0.42; line[k] = lp; }
    let k = 0; for (let s = 0; s < n; s++) { const nx = (k + 1) % p; d[s] = line[k]; line[k] = (line[k] * 0.5 + line[nx] * 0.5) * 0.9968; k = nx; }
    for (let s = 0; s < 1200; s++) d[n - 1 - s] *= s / 1200;
    b = c.createBuffer(1, n, sr); b.copyToChannel(d, 0); this.cache.set(i, b); return b;
  }

  pluck(i: number, vel: number, rate = 1) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime; if (t - this.last < 0.018) return; this.last = t;
    const s = c.createBufferSource(), g = c.createGain(), pan = c.createStereoPanner(), f = c.createBiquadFilter();
    s.buffer = this.string(i); s.playbackRate.value = rate; g.gain.value = 0.10 + vel * 0.40; pan.pan.value = (i < 5 ? -1 : 1) * (0.65 - (i % 5) * 0.1); f.type = 'lowpass'; f.frequency.value = 900 + vel * 4200;
    s.connect(f).connect(g).connect(pan); pan.connect(this.out); pan.connect(this.wet); s.start();
  }

  snap(i: number) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime, n = c.createBuffer(1, c.sampleRate * 0.09, c.sampleRate), d = n.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * Math.exp(-k / (c.sampleRate * 0.006));
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; f.type = 'bandpass'; f.frequency.value = 1500 + (i % 5) * 480; f.Q.value = 1.1; g.gain.value = 0.75;
    s.connect(f).connect(g); g.connect(this.out); g.connect(this.wet); s.start();
    const o = c.createBufferSource(), og = c.createGain(); o.buffer = this.string(i); o.playbackRate.setValueAtTime(1.5, t); o.playbackRate.exponentialRampToValueAtTime(0.42, t + 0.5);
    og.gain.setValueAtTime(0.34, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.8); o.connect(og); og.connect(this.out); og.connect(this.wet); o.start(); o.stop(t + 0.85);
  }

  wake() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + 0.95;
    [146.83, 220, 293.66, 440, 587.33].forEach((f, k) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f * (1 + (k % 2 ? 0.002 : -0.002)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 / (1 + k * 0.4), t + 1.4 + k * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 7); o.connect(g); g.connect(this.wet); o.start(t); o.stop(t + 7.1); });
  }
}
