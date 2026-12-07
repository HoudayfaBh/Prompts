// Photographs VERTIGO states with headless Chrome. Needs the dev server.
//   node art/vertigo/shot.mjs <out-dir> <name>=<query>[@<js to run before the shot>] ...
//   SIZE=1440x813 WAIT=2500 SITE=http://localhost:5181 are optional
// e.g. node art/vertigo/shot.mjs /tmp/v wide="s=0&w=1" focus3="s=3&w=0"
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const site = process.env.SITE ?? 'http://localhost:5181';
const [W, H] = (process.env.SIZE ?? '1440x813').split('x').map(Number);
const DPR = +(process.env.DPR ?? 1);
const settle = +(process.env.WAIT ?? 2500);
const [outDir, ...shots] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });

const profile = mkdtempSync(join(tmpdir(), 'vertigo-shot-'));
const chrome = spawn(CHROME, ['--headless=new', '--use-angle=metal', '--hide-scrollbars', '--no-first-run', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${W},${H}`, 'about:blank']);
const closed = new Promise((r) => chrome.on('close', r));
try {
  const endpoint = await new Promise((ok, fail) => {
    let log = '';
    chrome.on('error', fail);
    chrome.stderr.on('data', (d) => { log += d; const m = log.match(/ws:\/\/(127\.0\.0\.1:\d+)\//); if (m) ok(m[1]); });
  });
  for (const spec of shots) {
    const eq = spec.indexOf('=');
    const name = spec.slice(0, eq);
    const [query, script] = spec.slice(eq + 1).split('@');
    const tab = await (await fetch(`http://${endpoint}/json/new`, { method: 'PUT' })).json();
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
    let id = 0;
    const pending = new Map();
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.method === 'Runtime.exceptionThrown') console.warn(`${name}: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`);
      if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) console.warn(`${name}: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
      if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) console.warn(`${name}: ${m.params.response.status} ${m.params.response.url}`);
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.error) p.fail(new Error(m.error.message)); else p.ok(m.result);
    };
    const send = (method, params = {}) => new Promise((ok, fail) => { pending.set(++id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); });
    await send('Runtime.enable'); await send('Network.enable'); await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: W < 700 });
    if (W < 700) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Page.navigate', { url: `${site}/vertigo/${query ? `?${query}` : ''}` });
    await wait(settle);
    if (script) {
      const r = await send('Runtime.evaluate', { expression: `(async()=>{${script}})()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) console.warn(`${name}: script: ${r.exceptionDetails.exception?.description}`);
      else if (r.result?.value !== undefined) console.log(`${name}:`, JSON.stringify(r.result.value));
      await wait(+(process.env.AFTER ?? 400));
    }
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
    writeFileSync(join(outDir, `${name}.jpg`), Buffer.from(data, 'base64'));
    console.log('shot', name);
    ws.close();
    await fetch(`http://${endpoint}/json/close/${tab.id}`);
  }
} catch (err) {
  console.error(err); process.exitCode = 1;
} finally {
  chrome.kill();
  await Promise.race([closed, wait(3000)]);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
