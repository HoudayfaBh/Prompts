/** Wind that thins as you climb, a footfall when the foam lets go, gravel under the ticks. All synthesised. */
export class Sound {
  on = false; private c?: AudioContext; private out!: GainNode; private wind!: GainNode; private tone!: BiquadFilterNode; private noise!: AudioBuffer;
  private build() {
    const c = (this.c = new AudioContext()); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination);
    const n = c.sampleRate * 6; this.noise = c.createBuffer(1, n, c.sampleRate); const d = this.noise.getChannelData(0); let a = 0; for (let i = 0; i < n; i++) { a = a * 0.985 + (Math.random() * 2 - 1) * 0.08; d[i] = a; } for (let i = 0; i < 4096; i++) { const k = i / 4096; d[i] = d[i] * k + d[n - 4096 + i] * (1 - k); }
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.loopEnd = 6 - 4096 / c.sampleRate; this.tone = c.createBiquadFilter(); this.tone.type = 'bandpass'; this.tone.frequency.value = 340; this.tone.Q.value = 0.8; this.wind = c.createGain(); this.wind.gain.value = 0.5; s.connect(this.tone).connect(this.wind).connect(this.out); s.start();
    const l = c.createOscillator(), g = c.createGain(); l.frequency.value = 0.09; g.gain.value = 130; l.connect(g).connect(this.tone.frequency); l.start();
  }
  async toggle() { this.on = !this.on; if (this.on && !this.c) this.build(); await this.c!.resume(); this.out.gain.setTargetAtTime(this.on ? 0.8 : 0, this.c!.currentTime, 0.3); if (!this.on) setTimeout(() => { if (!this.on) this.c?.suspend(); }, 1800); }
  climb(k: number, speed: number) { if (!this.on || !this.c) return; const t = this.c.currentTime; this.tone.frequency.setTargetAtTime(280 + k * 520, t, 0.5); this.wind.gain.setTargetAtTime(0.32 + k * 0.5 + Math.min(0.4, speed * 0.12), t, 0.3); }
  private hit(f: number, q: number, len: number, vol: number, rate = 1) { const c = this.c!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; s.playbackRate.value = rate; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random() * 4, len + 0.05); }
  strike(force: number) { if (!this.on || !this.c) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16); g.gain.setValueAtTime(0.55 * force, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.45); this.hit(1900, 0.7, 0.16, 1.1 * force, 2); this.hit(700, 1, 0.3, 0.8 * force); }
  tap() { if (this.on && this.c) this.hit(2600 + Math.random() * 1400, 2, 0.05, 0.35, 2); }
}
