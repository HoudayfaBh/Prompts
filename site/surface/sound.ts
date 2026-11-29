/** The recordings are scrubbed, not played: the rip is granular and follows how fast the paper is really giving way. */
export class Sound {
  on = false;
  private ac?: AudioContext; private out!: GainNode; private buf: Record<string, AudioBuffer> = {}; private amb!: GainNode; private low!: BiquadFilterNode; private head = 0; private next = 0; private stoneAt = 0;
  async toggle() {
    this.on = !this.on;
    if (!this.ac) {
      this.ac = new AudioContext(); this.out = this.ac.createGain(); this.out.gain.value = 0;
      const lim = this.ac.createDynamicsCompressor(); this.out.connect(lim).connect(this.ac.destination);
      await Promise.all(['rip', 'stone', 'amb'].map(async (n) => { this.buf[n] = await this.ac!.decodeAudioData(await (await fetch(`./audio/${n}.mp3`)).arrayBuffer()); }));
      this.amb = this.ac.createGain(); this.amb.gain.value = 0; this.low = this.ac.createBiquadFilter(); this.low.type = 'lowpass'; this.low.frequency.value = 300;
      const s = this.ac.createBufferSource(); s.buffer = this.buf.amb; s.loop = true; s.connect(this.low).connect(this.amb).connect(this.out); s.start();
    }
    await this.ac.resume(); this.out.gain.setTargetAtTime(this.on ? 0.9 : 0, this.ac.currentTime, 0.08);
  }
  private grain(n: string, at: number, dur: number, gain: number, rate: number, pan: number) {
    const a = this.ac!, s = a.createBufferSource(), g = a.createGain(), p = a.createStereoPanner(), t = a.currentTime; s.buffer = this.buf[n]; s.playbackRate.value = rate; p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.25); g.gain.linearRampToValueAtTime(0, t + dur); s.connect(g).connect(p).connect(this.out); s.start(t, at, dur * rate + 0.02);
  }
  /** rip: how fast the tear is running. strain: 0..1. open: 0..1 */
  frame(rip: number, strain: number, open: number, pan: number) {
    if (!this.ac || !this.on || !this.buf.amb) return; const t = this.ac.currentTime;
    this.amb.gain.setTargetAtTime(open * 0.9, t, 0.4); this.low.frequency.setTargetAtTime(220 + 7000 * open * open, t, 0.4);
    if (rip > 0.03 && t > this.next) { const d = this.buf.rip.duration - 1.2; this.head = (this.head + 0.045 + rip * 0.12 + Math.random() * 0.05) % d; this.grain('rip', 0.4 + this.head, 0.10 + Math.random() * 0.07, Math.min(1, 0.25 + rip * 1.1), 0.82 + rip * 0.25 + Math.random() * 0.1, pan * 0.5 + (Math.random() - 0.5) * 0.5); this.next = t + 0.028 + Math.random() * 0.02; }
    if (strain > 0.25 && t > this.stoneAt) { this.grain('stone', 0.2 + Math.random() * 2.5, 0.8, 0.22 * strain, 0.75 + Math.random() * 0.2, pan); this.stoneAt = t + 0.5 + Math.random() * 0.7; }
  }
  thud(g: number) { if (this.ac && this.on && this.buf.stone) this.grain('stone', 0.1, 0.5, g, 0.6, 0); }
}
