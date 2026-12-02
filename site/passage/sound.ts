// Off until asked. Recorded beds of station, steam, wheels, snow, tunnel, morning air and sea follow the story; no music.

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}passage/sound/`;

/** Where each bed is heard, in screens: [fade in from, full at, full until, gone at], and how loud. */
const beds: Record<string, [number, number, number, number, number][]> = {
  hall: [[-1, 0, 1.6, 2.6, .8]],
  steam: [[1.6, 2.6, 5.2, 6.4, .75]],
  wheels: [[5.6, 6.4, 9.2, 10.0, .7], [13.0, 13.6, 14.6, 15.2, .5], [16.2, 17.2, 20.2, 21.0, .38]],
  border: [[9.4, 10.3, 12.8, 13.5, .8]],
  tunnel: [[13.1, 13.5, 14.6, 15.1, .7]],
  dawn: [[14.8, 15.2, 17.0, 18.0, .7]],
  sea: [[20.4, 21.4, 22.8, 23.6, .8]],
  quay: [[22.8, 23.6, 40, 41, .75]],
};
const shots = ['whistle', 'punch', 'stamp', 'tear', 'flip', 'horn'] as const;
export type Shot = (typeof shots)[number];

export class Sound {
  on = false;
  private ctx?: AudioContext;
  private master!: GainNode;
  private gains: Record<string, GainNode> = {};
  private buf: Partial<Record<string, AudioBuffer>> = {};
  private steamBoost?: GainNode;

  set(on: boolean) {
    this.on = on;
    if (on && !this.ctx) this.build();
    if (!this.ctx) return;
    if (on) void this.ctx.resume();
    this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, on ? .8 : .25);
  }

  private async fetch(name: string) {
    const ctx = this.ctx!;
    const r = await fetch(`${base}${name}.mp3`);
    return ctx.decodeAudioData(await r.arrayBuffer());
  }

  private build() {
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    for (const name of Object.keys(beds)) {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(this.master); this.gains[name] = g;
      this.fetch(name).then((b) => {
        const src = ctx.createBufferSource(); src.buffer = b; src.loop = true;
        if (name === 'steam') { this.steamBoost = ctx.createGain(); this.steamBoost.gain.value = 1; src.connect(this.steamBoost).connect(g); }
        else src.connect(g);
        src.start(0, Math.random() * b.duration);
      }).catch(() => {});
    }
    for (const s of shots) this.fetch(s).then((b) => { this.buf[s] = b; }).catch(() => {});
  }

  /** Every frame, with the story position and how hard the engine is working (0..1). */
  follow(s: number, pressure: number, speed: number) {
    const ctx = this.ctx; if (!ctx || !this.on) return;
    for (const name in beds) {
      let v = 0;
      for (const [a, b, c, d, gain] of beds[name]) {
        const k = s < a || s > d ? 0 : s < b ? (s - a) / (b - a) : s <= c ? 1 : 1 - (s - c) / (d - c);
        v = Math.max(v, k * gain);
      }
      if (name === 'wheels') v *= .25 + .75 * speed;
      this.gains[name].gain.setTargetAtTime(v, ctx.currentTime, .25);
    }
    this.steamBoost?.gain.setTargetAtTime(1 + pressure * 1.6, ctx.currentTime, .1);
  }

  play(s: Shot, gain = 1, rate = 1) {
    const ctx = this.ctx, b = this.buf[s]; if (!ctx || !b || !this.on) return;
    const src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(g).connect(this.master); src.start();
  }
}
