// Photographs each of the studio's sites at several depths, for THE ARCHIVE's walls.
// node art/archive/capture.mjs <outDir> [slug ...]     (needs a dev server; SITE=http://localhost:5181)
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const site = process.env.SITE ?? 'http://localhost:5181';
const [out, ...only] = process.argv.slice(2);
const all = ['ronin', 'abyss', 'clause', 'obsidian', 'marionette', 'terra', 'stride', 'vista', 'architect', 'unwritten',
  'cartographia', 'solitude', 'hive', 'folio', 'forma', 'chronos', 'singularity', 'passage', 'verdant', 'linea', 'pigment',
  'unknown', 'vector', 'below', 'musashi', 'aer', 'prism', 'aurel', 'sumi', 'calea', 'tideline', 'other', 'offseason',
  'underground', 'uniform', 'altitude', 'otto', 'district', 'navarro', 'monolith', 'negative', 'cove'];
const slugs = only.length ? only : all;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const W = 1600, H = 1000, DPR = +(process.env.DPR ?? 1);

mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'archive-cap-'));
const chrome = spawn(CHROME, ['--headless=new', '--use-angle=metal', '--hide-scrollbars', '--no-first-run', '--mute-audio',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${W},${H}`, 'about:blank']);
const closed = new Promise((r) => chrome.on('close', r));

try {
  const endpoint = await new Promise((ok, fail) => {
    let log = '';
    chrome.on('error', fail);
    chrome.on('close', () => fail(new Error(log || 'Chrome closed early')));
    chrome.stderr.on('data', (d) => { log += d; const m = log.match(/ws:\/\/(127\.0\.0\.1:\d+)\//); if (m) ok(m[1]); });
  });

  for (const slug of slugs) {
    const tab = await (await fetch(`http://${endpoint}/json/new`, { method: 'PUT' })).json();
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
    let id = 0;
    const pending = new Map();
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.error) p.fail(new Error(m.error.message)); else p.ok(m.result);
    };
    const send = (method, params = {}) => new Promise((ok, fail) => {
      pending.set(++id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.value;
    const shot = async (k) => {
      const { data } = await send('Page.captureScreenshot', { format: 'webp', quality: 84 });
      writeFileSync(join(out, `${slug}-${k}.webp`), Buffer.from(data, 'base64'));
    };
    const glide = async (x0, y0, x1, y1) => {
      for (let i = 1; i <= 24; i++) {
        const t = i / 24;
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t });
        await wait(16);
      }
    };
    const wheel = async (total) => {
      let left = total;
      while (left > 0) {
        const d = Math.min(100, left);
        await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W / 2, y: H / 2, deltaX: 0, deltaY: d });
        left -= d;
        await wait(18);
      }
    };

    try {
      await send('Runtime.enable');
      await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
      await send('Page.navigate', { url: `${site}/${slug}/` });
      await wait(11_000);
      await glide(W * 0.5, H * 0.5, W * 0.62, H * 0.46);
      await wait(900);
      await shot(0);
      const tall = (await evaluate('document.documentElement.scrollHeight - innerHeight')) ?? 0;
      const spots = [[0.3, 0.4], [0.68, 0.55], [0.45, 0.35], [0.6, 0.6], [0.4, 0.5]];
      let last = [W * 0.62, H * 0.46];
      for (let k = 1; k <= 5; k++) {
        const step = tall > 400 ? Math.max(700, tall / 5.4) : 1100;
        await wheel(step);
        const to = [W * spots[k - 1][0], H * spots[k - 1][1]];
        await glide(last[0], last[1], to[0], to[1]);
        last = to;
        await wait(3300);
        await shot(k);
      }
      console.log(`captured ${slug} (page ${Math.round(tall)} px)`);
    } catch (err) {
      console.warn(`${slug}: ${err.message}`);
    }
    ws.close();
    await fetch(`http://${endpoint}/json/close/${tab.id}`);
  }
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  chrome.kill();
  await Promise.race([closed, wait(3000)]);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
