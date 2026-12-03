import { smooth, type Layout } from './layout';

// Off until asked. Natural sound only: a storm bed (wind, far thunder) that gives way to a quiet
// room once the painting hangs on the wall, the brush on paper while a stroke is being drawn
// (filtered noise, louder and brighter the faster the scroll draws), and one knock when the seal lands.
export class Sound {
  private ctx: AudioContext | null = null;
  private storm: GainNode | null = null;
  private room: GainNode | null = null;
  private brush: GainNode | null = null;
  private brushTone: BiquadFilterNode | null = null;
  private knock: AudioBuffer | null = null;
  private on = false;
  private loading: Promise<void> | null = null;
  private pressed = false;
  constructor(private base: string) {}

  private async start() {
    const ctx = (this.ctx = new AudioContext());
    const load = async (n: string) => ctx.decodeAudioData(await (await fetch(`${this.base}sumi/${n}.mp3`)).arrayBuffer());
    const [a, b, d] = await Promise.all([load('storm'), load('room'), load('seal')]);
    const bed = (buf: AudioBuffer) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const g = ctx.createGain(); g.gain.value = 0; s.connect(g).connect(ctx.destination); s.start(); return g; };
    this.storm = bed(a); this.room = bed(b); this.knock = d;
    // bristles on paper: noise, grainy and band-passed
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), ch = buf.getChannelData(0);
    let grain = 0;
    for (let i = 0; i < len; i++) { if (i % 64 === 0) grain = 0.35 + Math.random() * 0.65; ch[i] = (Math.random() * 2 - 1) * grain; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.7;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(hp).connect(bp).connect(g).connect(ctx.destination); src.start();
    this.brush = g; this.brushTone = bp;
  }

  toggle() {
    this.on = !this.on;
    if (this.on && !this.loading) this.loading = this.start().catch(() => {});
    if (this.ctx) (this.on ? this.ctx.resume() : this.ctx.suspend());
    return this.on;
  }

  /** drawing: 0..1, how much of a stroke is being laid down right now */
  update(s: { top: number; L: Layout; zoom: number; press: number; drawing: number }) {
    const landed = s.press > 0.68;
    if (landed && !this.pressed && this.on && this.ctx && this.knock) {
      const src = this.ctx.createBufferSource(); src.buffer = this.knock;
      const g = this.ctx.createGain(); g.gain.value = 0.9; src.connect(g).connect(this.ctx.destination); src.start();
    }
    this.pressed = landed;
    if (!this.ctx || !this.storm || !this.room || !this.brush || !this.brushTone || !this.on) return;
    const t = this.ctx.currentTime, L = s.L;
    const end = smooth(0, 0.7, s.zoom);
    const storm = 1 - smooth(0.6, 2.4, s.top) * 0.7 + smooth(L.endTop - 1.2, L.endTop, s.top) * 0.35;
    this.storm.gain.setTargetAtTime(storm * 0.75 * (1 - end * 0.9), t, 0.5);
    this.room.gain.setTargetAtTime(0.6 * end, t, 0.8);
    const d = Math.min(1, s.drawing);
    this.brush.gain.setTargetAtTime(d * 0.32 * (1 - end), t, 0.06);
    this.brushTone.frequency.setTargetAtTime(1800 + d * 2200, t, 0.08);
  }
}
