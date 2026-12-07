// Dev tool: photograph a page in headless Chrome, optionally after running steps.
// node art/archive/shot.mjs <out.png> <url> [--wait 4000] [--size 1600x900] [--step "js;;waitMs;;out.png"]...
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const out = args[0], url = args[1];
const opt = (k, d) => { const i = args.indexOf(k); return i > 0 ? args[i + 1] : d; };
const steps = args.map((a, i) => (a === '--step' ? args[i + 1] : null)).filter(Boolean);
const [W, H] = opt('--size', '1600x900').split('x').map(Number);
const dpr = Number(opt('--dpr', '1'));
const waitMs = Number(opt('--wait', '4000'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = mkdtempSync(join(tmpdir(), 'archive-shot-'));
const chrome = spawn(CHROME, ['--headless=new', '--use-angle=metal', '--hide-scrollbars', '--no-first-run', '--mute-audio', '--enable-unsafe-swiftshader',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${W},${H}`, 'about:blank']);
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
  let id = 0; const pending = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Runtime.exceptionThrown') console.log('EXCEPTION', m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled') console.log(`[${m.params.type}]`, m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 1500));
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) console.log('HTTP', m.params.response.status, m.params.response.url);
    const p = pending.get(m.id); if (!p) return; pending.delete(m.id);
    if (m.error) p.fail(new Error(m.error.message)); else p.ok(m.result);
  };
  const send = (method, params = {}) => new Promise((ok, fail) => { pending.set(++id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); });
  const shot = async (file) => {
    const { data } = await send('Page.captureScreenshot', { format: file.endsWith('.jpg') ? 'jpeg' : 'png', quality: 90 });
    writeFileSync(file, Buffer.from(data, 'base64'));
  };
  await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: dpr, mobile: false });
  await send('Page.navigate', { url });
  await wait(waitMs);
  if (out !== '-') await shot(out);
  for (const s of steps) {
    const [js, ms, file] = s.split(';;');
    if (js.startsWith('mouse:')) { const [x, y, kind = 'mouseMoved'] = js.slice(6).split(','); 
      if (kind === 'click') { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: +x, y: +y, button: 'left', clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: +x, y: +y, button: 'left', clickCount: 1 }); }
      else await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: +x, y: +y }); }
    else if (js.startsWith('wheel:')) { const d = +js.slice(6); await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W / 2, y: H / 2, deltaX: 0, deltaY: d }); }
    else if (js.startsWith('key:')) { const key = js.slice(4); await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key }); }
    else if (js) { const r = await send('Runtime.evaluate', { expression: js, returnByValue: true, awaitPromise: true }); if (r.result?.value !== undefined) console.log('=>', JSON.stringify(r.result.value)); if (r.exceptionDetails) console.log('EVAL ERROR', r.exceptionDetails.exception?.description); }
    await wait(Number(ms || 0));
    if (file) await shot(file);
  }
  ws.close();
} catch (e) { console.error(e); process.exitCode = 1; } finally {
  chrome.kill(); await Promise.race([closed, wait(3000)]);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
