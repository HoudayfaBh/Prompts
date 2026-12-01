import { ant } from './crew';

/** One finished piece of work, as it happened. Times are seconds on the tape, 0 to 100. */
interface Task { id: string; caste: string; name: string; at: [number, number]; from: string[]; t: [number, number]; back?: [number, number] }
interface Job { tab: string; file: string; brief: string; took: string; spend: number; crew: number; tasks: Task[]; log: [number, string, string][]; doc: string; lines: [number, string][] }

const layout = (names: [string, string][]): Task[] => {
  const spec: [string, [number, number], string[], [number, number]][] = [
    ['a', [0.2, 0.5], [], [6, 14]],
    ['b', [0.46, 0.14], ['a'], [16, 38]], ['c', [0.46, 0.5], ['a'], [16, 46]], ['d', [0.46, 0.86], ['a'], [18, 42]],
    ['e', [0.72, 0.28], ['b', 'c'], [48, 66]], ['f', [0.72, 0.74], ['c', 'd'], [47, 60]],
    ['g', [0.93, 0.5], ['e', 'f'], [68, 92]],
  ];
  return spec.map(([id, at, from, t], i) => ({ id, at, from, t, caste: names[i][0], name: names[i][1] }));
};

export const jobs: Job[] = [
  {
    tab: 'Open a market', file: 'WHOLESALE.PLAN', took: '41 min', spend: 6.2, crew: 64,
    brief: 'Take our coffee to wholesale. Find forty cafés within 50 km that fit, set three price tiers, and write the first email to each one.',
    tasks: layout([['Cutter', 'Split the job'], ['Scout', 'Find cafés'], ['Scout', 'Read their menus'], ['Carrier', 'Pull our costs'], ['Builder', 'Write 40 emails'], ['Builder', 'Set price tiers'], ['Soldier', 'Check everything']]),
    log: [[2, 'You', 'left a brief'], [7, 'Cutter', 'one job became 112 small ones'], [17, 'Scout', '140 cafés on the map'], [24, 'Scout', 'dropped 61, they roast their own'], [30, 'Carrier', 'green cost, freight and labour from your ledger'], [37, 'Scout', 'trail is strong in the old town, sending 12 more'], [47, 'Builder', 'three tiers hold at 22 percent margin'], [56, 'Builder', '40 emails, each one quotes a real menu'], [71, 'Soldier', '3 cafés closed last month, sent back'], [80, 'Scout', '3 new cafés, checked by phone listing'], [90, 'Colony', 'quorum, 8 of 10']],
    doc: 'Wholesale plan', lines: [[50, '40 cafés, ranked by fit'], [54, 'Tier A  18.40 / kg   over 30 kg'], [57, 'Tier B  20.10 / kg   10 to 30 kg'], [60, 'Tier C  22.60 / kg   under 10 kg'], [66, '40 first emails, in your drafts'], [86, '3 replaced after checking'], [92, 'Every line links to its source']],
  },
  {
    tab: 'Read the contracts', file: 'RENEWALS.CSV', took: '18 min', spend: 3.1, crew: 48,
    brief: 'Read all 212 supplier contracts. Flag every one that renews by itself before March, and draft the notice for each.',
    tasks: layout([['Cutter', 'Split 212 files'], ['Carrier', 'Open and scan'], ['Scout', 'Find the clauses'], ['Scout', 'Find the dates'], ['Builder', 'Draft notices'], ['Builder', 'Fill the sheet'], ['Soldier', 'Read them twice']]),
    log: [[2, 'You', 'left a brief'], [7, 'Cutter', '212 files, 212 readers'], [17, 'Carrier', '9 are photographs, reading them anyway'], [25, 'Scout', 'renewal clauses in 88 of them'], [33, 'Scout', '31 renew before March'], [41, 'Scout', 'one date is written two ways, marked unsure'], [48, 'Builder', 'sheet is filling, clause and page on every row'], [58, 'Builder', '31 notices, in your template'], [72, 'Soldier', '2 already cancelled in email, sent back'], [82, 'Carrier', 'found both emails, attached'], [90, 'Colony', 'quorum, 10 of 10']],
    doc: 'Renewals before March', lines: [[49, '212 read, 88 renew by themselves'], [54, '31 before March'], [58, '29 notices ready to send'], [64, 'Earliest deadline: 9 January'], [78, '2 already cancelled, proof attached'], [86, '1 unclear date, yours to decide'], [92, 'Clause and page on every row']],
  },
  {
    tab: 'Move the code', file: 'BILLING-V2.PATCH', took: '2 h 06', spend: 14.8, crew: 120,
    brief: 'Move the billing service to the v2 payments API. Keep every test green and open one pull request I can read in ten minutes.',
    tasks: layout([['Cutter', 'Map the calls'], ['Scout', 'Read v2 docs'], ['Scout', 'Trace every caller'], ['Carrier', 'Record live traffic'], ['Builder', 'Port 61 calls'], ['Builder', 'Write the shim'], ['Soldier', 'Replay and break']]),
    log: [[2, 'You', 'left a brief'], [7, 'Cutter', '61 calls in 23 files'], [18, 'Scout', 'v2 rounds tax differently, marked'], [26, 'Carrier', 'recorded one day of traffic, names removed'], [34, 'Scout', 'two callers nobody lists, found in cron'], [45, 'Scout', 'trail strong around refunds, sending 20 more'], [50, 'Builder', 'shim in place, 44 calls ported'], [60, 'Builder', '61 of 61, tests green'], [71, 'Soldier', 'replay differs by 0.01 on 14 refunds, sent back'], [81, 'Builder', 'rounding fixed, replay is identical'], [90, 'Colony', 'quorum, 10 of 10']],
    doc: 'Pull request', lines: [[50, '23 files, 61 calls'], [54, 'One shim, removable in a line'], [60, '418 tests, all green'], [66, 'Two hidden cron callers ported'], [82, '14 refunds fixed after replay'], [88, 'One day of traffic replays the same'], [92, 'Summary: one page']],
  },
];

const clock = (t: number, took: string) => {
  const m = took.includes('h') ? 126 : parseInt(took, 10);
  const s = Math.round((t / 100) * m * 60);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, '0')).join(':');
};

export class Run {
  t = 0; playing = true; job = 0; seen = false;
  private boxes: HTMLElement[] = []; private last = 0; private logged = -1; private hold = 0;
  private $ = <T extends HTMLElement>(q: string) => this.root.querySelector<T>(q)!;
  constructor(private root: HTMLElement) {
    this.$('.tabs').innerHTML = jobs.map((j, i) => `<button type="button" role="tab" aria-selected="${i === 0}">${j.tab}</button>`).join('');
    [...this.$('.tabs').children].forEach((b, i) => b.addEventListener('click', () => this.load(i)));
    this.$('.play').addEventListener('click', () => { if (this.t >= 100) this.t = 0; this.playing = !this.playing; this.state(); });
    const bar = this.$<HTMLInputElement>('.tape input');
    bar.addEventListener('input', () => { this.t = +bar.value; this.playing = false; this.state(); this.render(); });
    this.load(0);
  }
  private state() { const b = this.$('.play'); b.textContent = this.playing ? 'Pause' : this.t >= 100 ? 'Again' : 'Play'; b.setAttribute('aria-label', `${b.textContent} the recording`); }
  load(i: number) {
    this.job = i; this.t = 0; this.playing = true; this.logged = -1; this.hold = 0;
    const j = jobs[i];
    [...this.$('.tabs').children].forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
    this.$('.map .boxes').innerHTML = j.tasks.map((t) => `<div class="task" style="left:${t.at[0] * 100}%;top:${t.at[1] * 100}%"><i></i><b>${t.name}</b><span>${t.caste}</span></div>`).join('');
    this.boxes = [...this.root.querySelectorAll<HTMLElement>('.task')];
    this.$('.log ol').innerHTML = '';
    this.$('.paper-doc h4').textContent = j.doc;
    this.$('.paper-doc ul').innerHTML = j.lines.map(([, l]) => `<li>${l}</li>`).join('');
    this.$('.file').textContent = j.file;
    this.state(); this.render();
  }
  frame(now: number) {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    if (!this.seen) return;
    if (this.playing) {
      this.t = Math.min(100, this.t + dt * 4.2);
      if (this.t >= 100 && (this.hold += dt) > 5) this.load((this.job + 1) % jobs.length);
    }
    this.render(); this.draw(now);
  }
  private render() {
    const j = jobs[this.job], t = this.t;
    this.$('.brief p').textContent = j.brief.slice(0, Math.round(Math.min(1, (t + 0.4) / 5) * j.brief.length));
    this.$('.brief p').classList.toggle('typing', t < 5.5);
    j.tasks.forEach((k, i) => {
      const p = Math.max(0, Math.min(1, (t - k.t[0]) / (k.t[1] - k.t[0])));
      const el = this.boxes[i];
      el.dataset.s = p <= 0 ? 'wait' : p < 1 ? 'work' : 'done';
      el.style.setProperty('--p', String(Math.round(p * 16) / 16));
    });
    const send = t > 70 && t < 82;
    this.boxes[4].classList.toggle('back', send);
    const upto = j.log.filter(([at]) => at <= t).length - 1;
    if (upto !== this.logged) {
      const ol = this.$('.log ol');
      if (upto < this.logged) { ol.innerHTML = ''; this.logged = -1; }
      for (let i = this.logged + 1; i <= upto; i++) ol.insertAdjacentHTML('beforeend', `<li><time>${clock(j.log[i][0], j.took)}</time><b>${j.log[i][1]}</b> ${j.log[i][2]}</li>`);
      this.logged = upto; ol.scrollTop = 1e6;
    }
    const li = this.$('.paper-doc ul').children;
    j.lines.forEach(([at], i) => li[i].classList.toggle('on', t >= at));
    this.$('.stamp').classList.toggle('on', t >= 93);
    this.$('.clock').textContent = clock(t, j.took);
    const busy = t < 6 ? 1 : t < 16 ? 8 : t < 46 ? j.crew : t < 70 ? Math.round(j.crew * 0.7) : t < 93 ? Math.round(j.crew * 0.4) : 0;
    this.$('.busy').textContent = `${busy} agents`;
    this.$('.spend').textContent = `$${(j.spend * Math.min(1, t / 95)).toFixed(2)} of $20`;
    const bar = this.$<HTMLInputElement>('.tape input');
    if (document.activeElement !== bar || this.playing) bar.value = String(t);
    bar.style.setProperty('--p', `${t}%`);
    if (t >= 100) this.state();
  }
  private draw(now: number) {
    const c = this.$<HTMLCanvasElement>('.map canvas'), w = c.clientWidth, h = c.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
    if (!w) return;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    const g = c.getContext('2d')!; g.setTransform(d, 0, 0, d, 0, 0); g.imageSmoothingEnabled = false; g.clearRect(0, 0, w, h);
    const j = jobs[this.job], t = this.t, pos = (p: [number, number]): [number, number] => [p[0] * w, p[1] * h];
    const nest: [number, number] = [0.035 * w, 0.5 * h];
    const edges: { a: [number, number]; b: [number, number]; t: [number, number]; rev?: boolean }[] = [];
    for (const k of j.tasks) {
      if (!k.from.length) edges.push({ a: nest, b: pos(k.at), t: [3, k.t[1]] });
      for (const f of k.from) { const s = j.tasks.find((x) => x.id === f)!; edges.push({ a: pos(s.at), b: pos(k.at), t: [s.t[1] - (s.t[1] - s.t[0]) * 0.5, k.t[1]] }); }
    }
    edges.push({ a: pos(j.tasks[6].at), b: pos(j.tasks[4].at), t: [70, 82], rev: true });
    for (const e of edges) {
      const on = t > e.t[0], live = on && t < e.t[1];
      const mx = (e.a[0] + e.b[0]) / 2;
      const seg = [Math.abs(mx - e.a[0]), Math.abs(e.b[1] - e.a[1]), Math.abs(e.b[0] - mx)], L = seg[0] + seg[1] + seg[2];
      const sx = Math.sign(e.b[0] - e.a[0]) || 1, sy = Math.sign(e.b[1] - e.a[1]);
      const at = (s: number): [number, number, number] => s < seg[0] ? [e.a[0] + sx * s, e.a[1], sx > 0 ? 0 : Math.PI]
        : s < seg[0] + seg[1] ? [mx, e.a[1] + sy * (s - seg[0]), sy * Math.PI / 2] : [mx + sx * (s - seg[0] - seg[1]), e.b[1], sx > 0 ? 0 : Math.PI];
      if (!e.rev) {
        g.fillStyle = on ? '#0b0b0a' : '#b5b2a8';
        const heavy = live ? 2 : 1;
        for (let s = 0; s < L; s += 6) { const [x, y, r] = at(s); const flat = r === 0 || r === Math.PI; g.fillRect(Math.round(x) - (flat ? 2 : heavy / 2), Math.round(y) - (flat ? heavy / 2 : 2), flat ? 4 : heavy, flat ? heavy : 4); }
      }
      if (live) {
        const n = Math.max(2, Math.round(L / 34));
        for (let i = 0; i < n; i++) {
          const k = (t * (e.rev ? 0.16 : 0.11) + i / n) % 1, [x, y, r] = at(k * L), o = ((i * 37) % 7) - 3;
          const X = x + (r === 0 || r === Math.PI ? 0 : o), Y = y + (r === 0 || r === Math.PI ? o : 0), col = e.rev ? '#ff5a00' : '#0b0b0a';
          ant(g, col, X, Y, r, now / 60 + i, 1, 13);
          g.fillStyle = col; g.fillRect(Math.round(X + Math.cos(r) * 8 - 2), Math.round(Y + Math.sin(r) * 8 - 2), 4, 4);
        }
      }
    }
    g.fillStyle = '#0b0b0a'; g.beginPath(); g.arc(nest[0], nest[1], 9, 0, 7); g.fill(); g.fillStyle = '#e9e7df'; g.beginPath(); g.arc(nest[0], nest[1], 4, 0, 7); g.fill();
  }
}
