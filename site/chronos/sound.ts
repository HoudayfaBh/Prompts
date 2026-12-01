/** The sound of it. An escapement makes three noises a beat: the unlocking, the impulse, and the drop, which is the one you hear. */
export class Sound {
  on = false; private c: AudioContext | null = null; private out!: GainNode; private low!: BiquadFilterNode; private noise!: AudioBuffer; private k = 0;
  toggle() {
    this.on = !this.on; if (this.on && !this.c) {
      const c = (this.c = new AudioContext()), n = c.createBuffer(1, c.sampleRate * 0.25, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
      this.out = c.createGain(); this.low = c.createBiquadFilter(); this.low.type = 'lowpass'; this.low.frequency.value = 9000; this.low.connect(this.out); this.out.connect(c.destination); this.out.gain.value = 0;
    }
    void this.c?.resume(); this.out?.gain.setTargetAtTime(this.on ? 1 : 0, this.c!.currentTime, 0.04); return this.on;
  }
  /** How close the ear is: 0 through the case, 1 with the case open. */
  near(v: number) { if (!this.c || !this.on) return; this.k = v; this.low.frequency.setTargetAtTime(1800 + v * 11000, this.c.currentTime, 0.1); }
  private click(at: number, gain: number, freqs: [number, number, number][], body = 0) {
    const c = this.c!, t = c.currentTime + at; for (const [f, q, d] of freqs) { const s = c.createBufferSource(); s.buffer = this.noise; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.0004); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b).connect(g).connect(this.low); s.start(t, Math.random() * 0.2, d + 0.02); }
    if (body) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(310, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.03); g.gain.setValueAtTime(body, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035); o.connect(g).connect(this.low); o.start(t); o.stop(t + 0.05); }
  }
  private get ready() { return this.on && this.c && this.c.state === 'running'; }
  beat(n: number) { if (!this.ready) return; const v = 0.16 + this.k * 0.5, p = n % 2 ? 1 : 0.94; this.click(0, v * 0.35, [[4200 * p, 9, 0.006]]); this.click(0.0035, v * 0.5, [[5600 * p, 8, 0.007], [2600, 6, 0.006]]); this.click(0.0095, v, [[3500 * p, 11, 0.016], [6900 * p, 10, 0.011], [1500, 5, 0.009]], v * 0.1); }
  /** One of the three, on its own. */
  stage(k: number) { if (!this.ready) return; if (k === 1) this.click(0, 0.35, [[4200, 9, 0.012]]); else if (k === 2) this.click(0, 0.5, [[5600, 8, 0.016], [2600, 6, 0.014]]); else this.click(0, 0.95, [[3500, 11, 0.05], [6900, 10, 0.03], [1500, 5, 0.03]], 0.12); }
  ratchet() { if (this.ready) this.click(0, 0.4, [[2300 + Math.random() * 300, 10, 0.013], [4700, 8, 0.008]], 0.05); }
  set(v = 1) { if (this.ready) this.click(0, 0.28 * v, [[2900 + Math.random() * 1400, 16, 0.03], [5200 + Math.random() * 900, 18, 0.022]], 0.05 * v); }
}
