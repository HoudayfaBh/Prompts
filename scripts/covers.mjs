// Photographs each hero with headless Chrome. Needs `npm run dev` running.
// npm run covers            all heroes
// npm run covers -- abyss   just one
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { heroes } from '../heroes.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const site = process.env.SITE ?? 'http://localhost:4100';
const settle = 20_000; // long enough for every intro to finish
const only = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), 'covers-'));
const chrome = spawn(CHROME, ['--headless=new', '--use-angle=metal', '--hide-scrollbars', '--no-first-run',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1600,1000', 'about:blank']);

mkdirSync(join(root, 'site/public/covers'), { recursive: true });
const closed = new Promise((r) => chrome.on('close', r));
try {
  const endpoint = await new Promise((ok, fail) => {
    let log = '';
    chrome.on('error', fail);
    chrome.on('close', () => fail(new Error(log || 'Chrome closed early')));
    chrome.stderr.on('data', (d) => { log += d; const m = log.match(/ws:\/\/(127\.0\.0\.1:\d+)\//); if (m) ok(m[1]); });
  });

  for (const { slug } of heroes()) {
    if (only.length && !only.includes(slug)) continue;
    const tab = await (await fetch(`http://${endpoint}/json/new`, { method: 'PUT' })).json();
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
    let id = 0;
    const pending = new Map();
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.method === 'Runtime.exceptionThrown') console.warn(`${slug}: ${m.params.exceptionDetails.exception?.description}`);
      if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) console.warn(`${slug}: ${m.params.response.status} ${m.params.response.url}`);
      const p = pending.get(m.id);
      if (m.error) p?.fail(new Error(m.error.message)); else p?.ok(m.result);
    };
    const send = (method, params = {}) => new Promise((ok, fail) => {
      pending.set(++id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const shot = async (scale, name) => {
      const { data } = await send('Page.captureScreenshot', {
        format: 'webp', quality: 82, clip: { x: 0, y: 0, width: 1600, height: 1000, scale },
      });
      writeFileSync(join(root, 'site/public/covers', name), Buffer.from(data, 'base64'));
    };
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `${site}/${slug}/` });
    await wait(settle);
    await shot(1, `${slug}.webp`);
    await shot(0.5, `${slug}-800.webp`);
    ws.close();
    await fetch(`http://${endpoint}/json/close/${tab.id}`);
    console.log(`covered ${slug}`);
  }
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  chrome.kill();
  await Promise.race([closed, wait(3000)]);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
