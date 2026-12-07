// Films each featured site scrolling from top to bottom (headless Chrome screencast).
// Needs the dev server. Frames land in art/vertigo/work/<slug>/, with times.json.
//   node art/vertigo/capture.mjs            all featured sites
//   node art/vertigo/capture.mjs calea      just one
//   SITE=http://localhost:5181 node ...     another dev server
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const site = process.env.SITE ?? 'http://localhost:5181';
const W = 1280, H = 800;
const featured = ['calea', 'chronos', 'sumi', 'pigment', 'offseason', 'terra', 'underground', 'cartographia', 'aurel', 'tideline'];
const only = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), 'vertigo-cap-'));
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

  for (const slug of (only.length ? only : featured)) {
    const out = join(here, 'work', slug);
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    const tab = await (await fetch(`http://${endpoint}/json/new`, { method: 'PUT' })).json();
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
    let id = 0;
    const pending = new Map();
    let onFrame = null;
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.method === 'Page.screencastFrame') { onFrame?.(m.params); return; }
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.error) p.fail(new Error(m.error.message)); else p.ok(m.result);
    };
    const send = (method, params = {}) => new Promise((ok, fail) => {
      pending.set(++id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const js = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
    const wheel = (dy) => send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W / 2, y: H / 2, deltaX: 0, deltaY: dy });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `${site}/${slug}/` });
    await wait(15_000);
    // rest the pointer somewhere quiet so hover states don't fire
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: W * 0.5, y: H * 0.62 });

    const tall = await js('document.documentElement.scrollHeight - innerHeight');
    const distance = tall > H * 0.5 ? tall : H * 7;      // pages that scroll by themselves get seven screens of wheel
    // warm-up: once down and back so nothing is decoded for the first time in the film
    for (let d = 0; d < distance; d += 240) { await wheel(240); await wait(40); }
    await wait(1200);
    await js('window.scrollTo(0, 0)');
    for (let d = 0; d < distance + 2400; d += 400) { await wheel(-400); await wait(24); }
    await wait(3500);

    const speed = Math.max(380, distance / 19);           // px per second of film
    const per = speed / 60;
    const frames = [];
    let travelled = 0, last = Date.now();
    const step = async () => {
      if (travelled < distance) { travelled += per; await wheel(per); }
      last = Date.now();
    };
    onFrame = async ({ data, metadata, sessionId }) => {
      frames.push(metadata.timestamp);
      writeFileSync(join(out, `f_${String(frames.length).padStart(4, '0')}.jpg`), Buffer.from(data, 'base64'));
      send('Page.screencastFrameAck', { sessionId }).catch(() => {});
      await step();
    };
    await send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
    const t0 = Date.now();
    let settled = 0;
    while (Date.now() - t0 < 60_000) {
      await wait(30);
      if (Date.now() - last > 90) await step();           // a still page sends no frames: keep the scroll going
      if (travelled >= distance) { settled += 30; if (settled > 1600) break; }
    }
    await send('Page.stopScreencast');
    onFrame = null;
    await wait(200);
    writeFileSync(join(out, 'times.json'), JSON.stringify({ frames, distance, tall, speed }));
    console.log(`${slug}: ${frames.length} frames, ${((frames.at(-1) - frames[0]) || 0).toFixed(1)} s, ${Math.round(distance)} px${tall > H * 0.5 ? '' : ' (wheel only)'}`);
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
