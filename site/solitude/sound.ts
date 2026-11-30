import { scenes } from './scenes';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}solitude/`;
const beds = ['meadow', 'room', 'water', 'dawn'] as const;

/** Off until asked. Four recorded beds of natural sound that follow the story. */
export class Sound {
  on = false;
  private ctx?: AudioContext;
  private master!: GainNode;
  private gains: Partial<Record<(typeof beds)[number], GainNode>> = {};

  set(on: boolean) {
    if (on && !this.ctx) this.build();
    this.on = on;
    if (!this.ctx) return;
    if (on) void this.ctx.resume();
    this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, on ? 1.1 : .35);
  }

  /** Call every frame with the story position. */
  follow(s: number) {
    const { ctx } = this;
    if (!ctx || !this.on) return;
    for (const b of beds) {
      let w = 0;
      scenes.forEach((sc, i) => { if (sc.sound === b) w += Math.max(0, 1 - Math.abs(s - i)); });
      this.gains[b]?.gain.setTargetAtTime(w, ctx.currentTime, .6);
    }
  }

  private build() {
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    for (const b of beds) {
      const g = this.gains[b] = ctx.createGain(); g.gain.value = 0; g.connect(this.master);
      void fetch(`${base}${b}.mp3`).then((r) => r.arrayBuffer()).then((x) => ctx.decodeAudioData(x)).then((buffer) => {
        const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
        src.loopStart = .06; src.loopEnd = buffer.duration - .06; src.connect(g); src.start();
      }).catch(() => {});
    }
  }
}
