// Wind in the canyon, the hush of the passage, then fire and night insects. All made on the spot.
export class Sound {
  on = false;
  private ctx?: AudioContext; private out!: GainNode; private day!: GainNode; private hall!: GainNode; private fire!: GainNode; private bugs!: GainNode;
  private next = 0; private crackle!: AudioBuffer; private fireLevel = 0;

  private build() {
    const c = (this.ctx = new AudioContext());
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination);
    const len = c.sampleRate * 8, noise = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = noise.getChannelData(ch); let a = 0, b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; a = a * 0.994 + w * 0.06; b = b * 0.96 + w * 0.1; d[i] = (a + b * 0.4) * 0.5; } for (let i = 0; i < 4096; i++) { const k = i / 4096; d[i] = d[i] * k + d[len - 4096 + i] * (1 - k); } }
    const bed = (type: BiquadFilterType, f: number, q: number, rate: number) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; s.loop = true; s.loopEnd = 8 - 4096 / c.sampleRate; s.playbackRate.value = rate; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(this.out); s.start(); return { fl, g }; };
    const wind = bed('bandpass', 420, 0.7, 1); this.day = wind.g;
    const lfo = c.createOscillator(), depth = c.createGain(); lfo.frequency.value = 0.07; depth.gain.value = 170; lfo.connect(depth).connect(wind.fl.frequency); lfo.start();
    this.hall = bed('lowpass', 190, 3, 0.7).g; this.fire = bed('lowpass', 520, 0.4, 1.3).g;
    this.bugs = c.createGain(); this.bugs.gain.value = 0; this.bugs.connect(this.out);
    for (const [f, r, pan] of [[4180, 17, -0.6], [3890, 14.3, 0.5]] as const) { const o = c.createOscillator(), am = c.createGain(), m = c.createOscillator(), mg = c.createGain(), pn = c.createStereoPanner(), sl = c.createOscillator(), sg = c.createGain(), gate = c.createGain(); o.frequency.value = f; am.gain.value = 0.5; m.frequency.value = r; mg.gain.value = 0.5; m.connect(mg).connect(am.gain); sl.frequency.value = 0.31 + pan * 0.1; sg.gain.value = 0.5; gate.gain.value = 0.5; sl.connect(sg).connect(gate.gain); pn.pan.value = pan; o.connect(am).connect(gate).connect(pn).connect(this.bugs); o.start(); m.start(); sl.start(); }
    const n = Math.floor(c.sampleRate * 0.05); this.crackle = c.createBuffer(1, n, c.sampleRate); const d = this.crackle.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 14);
  }
  async toggle() {
    this.on = !this.on;
    if (this.on && !this.ctx) this.build();
    await this.ctx!.resume();
    this.out.gain.setTargetAtTime(this.on ? 0.9 : 0, this.ctx!.currentTime, 0.5);
    if (!this.on) setTimeout(() => { if (!this.on) this.ctx?.suspend(); }, 2500);
  }
  /** Levels for the hour: open air, passage, fire, night. */
  mix(open: number, hall: number, fire: number, night: number, speed: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime, set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, t, 0.35);
    set(this.day, open * 0.55 + Math.min(0.35, speed * 0.12)); set(this.hall, hall * 0.9); set(this.fire, fire * 0.16); set(this.bugs, night * 0.010);
    this.fireLevel = fire;
    if (this.fireLevel > 0.05 && t > this.next) {
      this.next = t + 0.03 + Math.random() ** 2 * 0.5;
      const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
      s.buffer = this.crackle; s.playbackRate.value = 0.5 + Math.random() * 1.6; f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 3200; f.Q.value = 1.5; g.gain.value = this.fireLevel * (0.03 + Math.random() ** 3 * 0.3); p.pan.value = Math.random() * 0.6 - 0.3;
      s.connect(f).connect(g).connect(p).connect(this.out); s.start();
    }
  }
}
