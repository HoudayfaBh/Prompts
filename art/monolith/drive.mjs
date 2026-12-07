// Drives one page in headless Chrome:  node art/monolith/drive.mjs '<json>'
// { url, width, height, dpr, steps: [{ eval?, until?, wait?, shot?, timeout? }] }   until: JS expression polled until truthy
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const job = JSON.parse(process.argv[2]);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'monolith-'));
const W = job.width ?? 1440, H = job.height ?? 813, dpr = job.dpr ?? 1;
const chrome = spawn(CHROME, [job.headful ? '--no-startup-window' : '--headless=new', '--use-angle=metal', '--hide-scrollbars', '--no-first-run', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--enable-unsafe-swiftshader', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${W},${H}`, 'about:blank']);
const closed = new Promise((r) => chrome.on('close', r));
try {
  const endpoint = await new Promise((ok, fail) => {
    let log = '';
    chrome.on('error', fail);
    chrome.stderr.on('data', (d) => { log += d; const m = log.match(/ws:\/\/(127\.0\.0\.1:\d+)\//); if (m) ok(m[1]); });
  });
  const tab = await (await fetch(`http://${endpoint}/json/new`, { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Runtime.exceptionThrown') console.log('EXCEPTION', m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && !job.quiet) console.log('>', m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 600));
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) console.log('HTTP', m.params.response.status, m.params.response.url);
    const p = pending.get(m.id);
    if (p) { pending.delete(m.id); if (m.error) p.fail(new Error(m.error.message)); else p.ok(m.result); }
  };
  const send = (method, params = {}) => new Promise((ok, fail) => { pending.set(++id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) console.log('EVAL ERROR', r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result?.value;
  };
  await send('Runtime.enable'); await send('Network.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: dpr, mobile: !!job.mobile });
  if (job.mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url: job.url });
  for (const s of job.steps ?? []) {
    if (s.eval) { const v = await ev(s.eval); if (v !== undefined && s.print !== false) console.log('=', typeof v === 'string' ? v : JSON.stringify(v)); }
    if (s.until) { const t0 = Date.now(); while (!(await ev(s.until))) { if (Date.now() - t0 > (s.timeout ?? 60000)) { console.log('TIMEOUT', s.until); break; } await wait(150); } }
    if (s.mouse) await send('Input.dispatchMouseEvent', { type: s.mouse.type ?? 'mouseMoved', x: s.mouse.x, y: s.mouse.y, button: s.mouse.button ?? 'none', clickCount: s.mouse.clicks ?? 0 });
    if (s.wheel) await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: s.wheel.x ?? W / 2, y: s.wheel.y ?? H / 2, deltaX: 0, deltaY: s.wheel.dy });
    if (s.wait) await wait(s.wait);
    if (s.shot) {
      const { data } = await send('Page.captureScreenshot', { format: s.shot.endsWith('.png') ? 'png' : 'jpeg', quality: 92 });
      writeFileSync(s.shot, Buffer.from(data, 'base64')); console.log('shot', s.shot);
    }
  }
  ws.close();
} catch (err) { console.error(err); process.exitCode = 1; } finally {
  chrome.kill(); await Promise.race([closed, wait(3000)]);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
