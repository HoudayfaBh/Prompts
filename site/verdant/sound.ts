/** A garden early in the morning, rain when it is asked for, paper and earth. Nothing musical. Off until asked for. */
export class Sound {
  on = false; private c?: AudioContext; private out?: GainNode; private amb?: GainNode; private rainG?: GainNode; private noise?: AudioBuffer; private want = 0;
  constructor(private base: string) {}
  toggle() {
    this.on = !this.on; if (!this.c) this.make();
    const c = this.c!; if (this.on) c.resume(); this.out!.gain.setTargetAtTime(this.on ? 1 : 0, c.currentTime, 0.4); return this.on;
  }
  private make() {
    const c = this.c = new AudioContext(), out = this.out = c.createGain(); out.gain.value = 0; out.connect(c.destination);
    const n = c.sampleRate * 4, b = this.noise = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let p = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; p = p * 0.6 + w * 0.4; d[i] = p * Math.min(1, i / 2000, (n - i) / 2000); } }
    /* rain: two bands of noise and a patter of drops on leaves */
    const rg = this.rainG = c.createGain(); rg.gain.value = 0; rg.connect(out);
    for (const [f, q, a, off] of [[900, .5, .5, 0], [3800, .7, .32, 1.7]] as const) { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = c.createGain(); g.gain.value = a; s.connect(bp).connect(g).connect(rg); s.start(0, off); }
    const drops = () => { if (this.c && this.want > 0.05) { const t = c.currentTime; for (let i = 0; i < 6; i++) this.tap(t + Math.random() * 0.12, 2500 + Math.random() * 4000, 0.05 * this.want, rg); } setTimeout(drops, 110); }; drops();
    /* the garden bed, if the recording is there */
    this.amb = c.createGain(); this.amb.gain.value = 0; this.amb.connect(out);
    fetch(this.base + 'garden.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((a) => c.decodeAudioData(a)).then((buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(this.amb!); s.start(); }).catch(() => undefined);
  }
  private tap(t: number, f: number, a: number, to: AudioNode) {
    const c = this.c!, s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise!; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 6;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); s.connect(bp).connect(g).connect(to); s.start(t, Math.random() * 3, 0.07);
  }
  private burst(dur: number, f: number, q: number, a: number, type: BiquadFilterType = 'bandpass') {
    if (!this.on || !this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise!; bp.type = type; bp.frequency.value = f; bp.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + dur * 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(bp).connect(g).connect(this.out!); s.start(t, Math.random() * 3, dur + 0.05);
  }
  rain(v: number) { this.want = v; if (!this.c) return; this.rainG!.gain.setTargetAtTime(v * 0.55, this.c.currentTime, v ? 0.5 : 1.2); }
  rustle() { this.burst(0.28, 2600 + Math.random() * 1500, 0.9, 0.16); }
  leaf() { this.burst(0.5, 1800, 0.6, 0.12); }
  plant() { this.burst(0.35, 160, 1.2, 0.9, 'lowpass'); this.burst(0.2, 1200, 0.8, 0.08); }
  /** The bed is quiet under the paper and the night. */
  scene(s: number) { if (!this.c || !this.amb) return; const v = s < 9.3 ? 0.9 : s > 21.3 ? 0.7 : 0.25; if (Math.abs(this.amb.gain.value - v) > 0.01) this.amb.gain.setTargetAtTime(v, this.c.currentTime, 0.8); }
}
