/** Opt-in sound: a temple drone, and steel. Nothing is downloaded until it is asked for. */
export class Sound {
  private ctx?: AudioContext;
  private master?: GainNode;
  private steel?: AudioBuffer;
  private loading?: Promise<void>;
  on = false;

  private async open() {
    const ctx = (this.ctx = new AudioContext());
    const master = (this.master = ctx.createGain());
    master.gain.value = 0;
    master.connect(ctx.destination);
    const get = async (u: string) => ctx.decodeAudioData(await (await fetch(u)).arrayBuffer());
    const [room, steel] = await Promise.all([get(`${import.meta.env.BASE_URL}audio/room.mp3`), get(`${import.meta.env.BASE_URL}audio/steel.mp3`)]);
    this.steel = steel;
    // two overlapping copies, cross-faded, so the loop has no seam
    const len = room.duration, fade = Math.min(4, len / 4);
    const start = (at: number) => {
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = room; s.connect(g).connect(master);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.6, at + fade);
      g.gain.setValueAtTime(0.6, at + len - fade); g.gain.linearRampToValueAtTime(0, at + len);
      s.start(at);
      s.onended = () => s.disconnect();
      const next = at + len - fade;
      setTimeout(() => start(next), Math.max(0, (next - ctx.currentTime - 1) * 1000));
    };
    start(ctx.currentTime + 0.05);
  }

  async toggle() {
    this.on = !this.on;
    if (this.on) await (this.loading ??= this.open());
    await this.ctx?.resume();
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, this.on ? 0.6 : 0.2);
    return this.on;
  }

  cut(pan: number) {
    if (!this.on || !this.ctx || !this.steel || !this.master) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    s.buffer = this.steel; s.playbackRate.value = 0.92 + Math.random() * 0.16;
    g.gain.value = 0.7; p.pan.value = pan;
    s.connect(g).connect(p).connect(this.master); s.start();
  }
}
