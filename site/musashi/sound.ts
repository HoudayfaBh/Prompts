// Natural sound only: wind in the pines by day, crickets at dusk, and one blade at the cut.
// Off until the visitor asks for it.

export class Sound {
  private ctx?: AudioContext;
  private master?: GainNode;
  private day?: GainNode;
  private dusk?: GainNode;
  private cutBuf?: AudioBuffer;
  private ready?: Promise<void>;
  on = false;
  private lastCut = -1e9;

  constructor(private base: string) {}

  private async init() {
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    const load = async (f: string) => ctx.decodeAudioData(await (await fetch(this.base + f)).arrayBuffer());
    const [day, dusk, cut] = await Promise.all([load('sound/day.m4a'), load('sound/dusk.m4a'), load('sound/cut.m4a')]);
    this.cutBuf = cut;
    const loop = (buf: AudioBuffer) => {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(this.master!);
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      s.loopStart = 0.03; s.loopEnd = buf.duration - 0.03; // skip the codec's priming samples
      s.connect(g); s.start(0, 0.03);
      return g;
    };
    this.day = loop(day);
    this.dusk = loop(dusk);
  }

  async toggle() {
    this.on = !this.on;
    if (!this.ready) this.ready = this.init();
    await this.ready;
    const ctx = this.ctx!;
    if (ctx.state === 'suspended') await ctx.resume();
    const t = ctx.currentTime;
    this.master!.gain.cancelScheduledValues(t);
    this.master!.gain.setTargetAtTime(this.on ? 0.55 : 0, t, this.on ? 0.6 : 0.25);
    return this.on;
  }

  /** dusk: 0..1 how much of the evening is on screen */
  update(dusk: number) {
    if (!this.ctx || !this.day || !this.dusk) return;
    const t = this.ctx.currentTime;
    this.day.gain.setTargetAtTime(Math.cos(dusk * Math.PI / 2), t, 0.15);
    this.dusk.gain.setTargetAtTime(Math.sin(dusk * Math.PI / 2), t, 0.15);
  }

  cut() {
    if (!this.on || !this.ctx || !this.cutBuf) return;
    const now = performance.now();
    if (now - this.lastCut < 1500) return;
    this.lastCut = now;
    const s = this.ctx.createBufferSource(); s.buffer = this.cutBuf;
    const g = this.ctx.createGain(); g.gain.value = 0.8;
    s.connect(g); g.connect(this.master!); s.start();
  }

  suspend(hidden: boolean) {
    if (!this.ctx) return;
    if (hidden) this.ctx.suspend(); else if (this.on) this.ctx.resume();
  }
}
