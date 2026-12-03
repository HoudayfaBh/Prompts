import { smooth, type Layout } from './timeline';

// Two natural beds, off until asked: the lake at night (crickets, wind in the pines, water)
// and the flock (paper wings), louder when the sheets scatter or land.
export class Sound {
  private ctx: AudioContext | null = null;
  private night: GainNode | null = null;
  private wings: GainNode | null = null;
  private on = false;
  private loading: Promise<void> | null = null;
  constructor(private base: string) {}

  private async start() {
    const ctx = (this.ctx = new AudioContext());
    const load = async (n: string) => ctx.decodeAudioData(await (await fetch(`${this.base}aurel/${n}.mp3`)).arrayBuffer());
    const [a, b] = await Promise.all([load('night'), load('flutter')]);
    const bed = (buf: AudioBuffer) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const g = ctx.createGain(); g.gain.value = 0; s.connect(g).connect(ctx.destination); s.start(); return g; };
    this.night = bed(a); this.wings = bed(b);
  }

  toggle() {
    this.on = !this.on;
    if (this.on && !this.loading) this.loading = this.start();
    if (this.ctx) (this.on ? this.ctx.resume() : this.ctx.suspend());
    return this.on;
  }

  update(C: number, L: Layout, _n: number, hov: number[], overWater: boolean, speed: number) {
    if (!this.ctx || !this.night || !this.wings || !this.on) return;
    const t = this.ctx.currentTime;
    const dawn = smooth(L.MIST_Y, L.END, C);
    const nightLevel = 0.55 + 0.35 * smooth(0.4, 1.6, C) - 0.4 * dawn + 0.1 * Math.max(...hov) + (overWater ? 0.05 : 0);
    const landing = smooth(L.MIST_Y + 0.2, L.MIST_Y + 0.6, C) * (1 - smooth(L.END - 0.25, L.END, C));
    const wingLevel = 0.12 + Math.min(0.35, speed * 0.25) + 0.45 * landing;
    this.night.gain.setTargetAtTime(nightLevel * 0.8, t, 0.4);
    this.wings.gain.setTargetAtTime(wingLevel * 0.7, t, 0.25);
  }
}
