/** Every piece has a note. Stone knocks, chrome rings, and the finished thing sings the chord they were climbing towards.
    All of it is computed on the spot; nothing plays until asked. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28]; // D major pentatonic, two octaves and a bit
const note = (i: number) => 146.83 * Math.pow(2, SCALE[Math.max(0, Math.min(SCALE.length - 1, i))] / 12);

export class Sound {
  on = false;
  private ctx: AudioContext | null = null; private out!: GainNode; private wet!: ConvolverNode; private noise!: AudioBuffer; private bed!: GainNode; private hum!: BiquadFilterNode;

  async toggle() {
    this.on = !this.on;
    if (this.on && !this.ctx) this.build();
    if (!this.ctx) return;
    if (this.on) await this.ctx.resume();
    this.out.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.25);
  }

  private build() {
    const c = (this.ctx = new AudioContext());
    this.out = c.createGain(); this.out.gain.value = 0;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 5; this.out.connect(lim).connect(c.destination);
    // a tall stone room
    const len = c.sampleRate * 3.4, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += (Math.random() * 2 - 1 - lp) * (0.62 - 0.5 * t); d[i] = lp * Math.pow(1 - t, 3) * (i < 400 ? i / 400 : 1); } }
    this.wet = c.createConvolver(); this.wet.buffer = ir; const wg = c.createGain(); wg.gain.value = 0.5; this.wet.connect(wg).connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    // the room itself: air, and one low note that opens as the work closes
    this.bed = c.createGain(); this.bed.gain.value = 0.0; this.hum = c.createBiquadFilter(); this.hum.type = 'lowpass'; this.hum.frequency.value = 160; this.hum.connect(this.bed); this.bed.connect(this.out); this.bed.connect(this.wet);
    for (const [f, g] of [[73.42, 0.5], [110.0, 0.28], [146.83, 0.2], [220.2, 0.07]]) { const o = c.createOscillator(), a = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'triangle'; o.frequency.value = f; a.gain.value = g; l.frequency.value = 0.05 + g * 0.09; lg.gain.value = g * 0.35; l.connect(lg).connect(a.gain); o.connect(a).connect(this.hum); o.start(); l.start(); }
    const air = c.createBufferSource(), af = c.createBiquadFilter(), ag = c.createGain(); air.buffer = this.noise; air.loop = true; af.type = 'bandpass'; af.frequency.value = 420; af.Q.value = 0.4; ag.gain.value = 0.012; air.connect(af).connect(ag).connect(this.out); air.start();
  }

  private tone(f: number, gain: number, decay: number, pan: number, type: OscillatorType = 'sine', at = 0) {
    const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner();
    o.type = type; o.frequency.value = f; p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g).connect(p); p.connect(this.out); p.connect(this.wet); o.start(t); o.stop(t + decay + 0.05);
  }
  private knock(freq: number, gain: number, pan: number, dur = 0.03) {
    const c = this.ctx!, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.4; p.pan.value = pan; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(p); p.connect(this.out); p.connect(this.wet); s.start(t, Math.random() * 0.8, dur + 0.02);
  }

  /** kind: 0 marble, 1 chrome, 2 travertine. step: how many are home, of how many. */
  seat(kind: number, speed: number, pan: number, step: number, of: number) {
    if (!this.ctx || !this.on) return;
    const f = note(Math.round((step / of) * (SCALE.length - 3)) + (kind === 1 ? 2 : 0)), v = 0.35 + 0.65 * speed;
    if (kind === 1) { this.tone(f * 2, 0.085 * v, 1.5, pan); this.tone(f * 2 * 2.76, 0.035 * v, 0.8, pan); this.tone(f * 2 * 5.4, 0.014 * v, 0.35, pan); this.knock(5200, 0.10 * v, pan, 0.012); }
    else { const dull = kind === 2 ? 0.6 : 1; this.tone(f, 0.11 * v, 0.22 * (2 - dull), pan, 'triangle'); this.tone(f * 3.01, 0.022 * v * dull, 0.07, pan); this.tone(92, 0.16 * v, 0.11, pan); this.knock(2600 * dull, 0.20 * v, pan, 0.022); }
  }
  /** the finished sphere: the chord, struck softly and left to ring */
  whole() {
    if (!this.ctx || !this.on) return;
    [[146.83, 0.10, 4.5], [220.0, 0.075, 4.2], [293.66, 0.06, 3.8], [369.99, 0.05, 3.6], [440.0, 0.035, 3.2], [587.33, 0.022, 2.6], [1174.66, 0.008, 1.8]].forEach(([f, g, d], i) => { this.tone(f, g, d, (i % 2 ? 0.3 : -0.3), 'sine', i * 0.045); this.tone(f * 2.005, g * 0.18, d * 0.6, 0, 'sine', i * 0.045); });
  }
  /** the exposure: air drawn in, a light passing, and the chord again an octave higher, from far away */
  expose() {
    if (!this.ctx || !this.on) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(3600, t + 2.3); f.frequency.exponentialRampToValueAtTime(500, t + 4.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.075, t + 2.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.4); s.connect(f).connect(g); g.connect(this.out); g.connect(this.wet); s.start(t); s.stop(t + 4.5);
    [293.66, 440, 587.33, 739.99, 880, 1174.66].forEach((n, i) => this.tone(n, 0.034 - i * 0.004, 4.2, (i % 2 ? 0.5 : -0.5), 'sine', 0.5 + i * 0.32));
  }
  turn(i: number) { if (!this.ctx || !this.on) return; [0, 2, 4].forEach((k) => this.tone(note(i * 2 + k) * 2, 0.026, 1.8, 0, 'sine', k * 0.05)); }
  lift(kind: number, n: number) { if (!this.ctx || !this.on) return; this.seat(kind, 0.5, 0, n, 20); this.tone(note(Math.round(n / 2)) * 2, 0.03, 2.2, 0, 'sine', 0.1); }
  graze(kind: number, n: number) { if (!this.ctx || !this.on) return; this.tone(note(Math.round((n / 20) * 10)) * (kind === 1 ? 4 : 2), 0.012, kind === 1 ? 0.9 : 0.25, 0); }
  slice(i: number) { if (!this.ctx || !this.on) return; this.knock(3000 + i * 180, 0.05, 0, 0.05); this.tone(note(i % 12) * 2, 0.022, 0.7, 0.2); }
  /** it lets go */
  part(pan: number) { if (!this.ctx || !this.on) return; this.knock(900, 0.06, pan, 0.05); this.tone(110, 0.05, 0.3, pan, 'triangle'); }
  /** p: how far together the work is */
  frame(p: number) { if (!this.ctx || !this.on) return; const t = this.ctx.currentTime; this.bed.gain.setTargetAtTime(0.05 + 0.10 * p, t, 0.3); this.hum.frequency.setTargetAtTime(140 + 900 * p * p, t, 0.3); }
}
