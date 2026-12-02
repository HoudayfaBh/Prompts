/** Air in a large dark room, wind in the throat, and a knock. Nothing musical. Off until asked for. */
export class Sound {
  private c?: AudioContext; private g?: GainNode; private w?: GainNode; private f?: BiquadFilterNode; on = false; private click?: AudioBuffer;
  toggle() { this.on = !this.on; if (!this.c) this.make(); if (this.on) this.c!.resume(); this.g!.gain.setTargetAtTime(this.on ? 1 : 0, this.c!.currentTime, 0.5); return this.on; }
  private make() {
    const c = this.c = new AudioContext(), g = this.g = c.createGain(); g.gain.value = 0; g.connect(c.destination); const n = c.sampleRate * 8, b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let v = 0; for (let i = 0; i < n; i++) { v = v * 0.985 + (Math.random() * 2 - 1) * 0.05; d[i] = v * Math.min(1, i / 9000, (n - i) / 9000); } }
    const loop = (off: number) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.start(0, off); return s; };
    for (const [off, f, a, sw] of [[0, 190, .5, .05], [4, 620, .16, .083]] as const) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f; l.Q.value = .3; const w = c.createGain(); w.gain.value = a; const o = c.createOscillator(), og = c.createGain(); o.frequency.value = sw; og.gain.value = a * .45; o.connect(og).connect(w.gain); o.start(); loop(off).connect(l).connect(w).connect(g); }
    this.f = c.createBiquadFilter(); this.f.type = 'bandpass'; this.f.Q.value = .5; this.f.frequency.value = 400; this.w = c.createGain(); this.w.gain.value = 0; loop(2).connect(this.f).connect(this.w).connect(g);
    const m = this.click = c.createBuffer(1, 600, c.sampleRate), d = m.getChannelData(0); for (let i = 0; i < 600; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 45);
  }
  wind(v: number) { if (!this.on || !this.c) return; const t = this.c.currentTime; this.w!.gain.setTargetAtTime(v * 1.5, t, 0.15); this.f!.frequency.setTargetAtTime(240 + v * 900, t, 0.2); }
  press() { if (!this.on || !this.c) return; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = this.click!; s.playbackRate.value = 0.18; g.gain.value = 0.4; s.connect(g).connect(this.g!); s.start(); }
}
