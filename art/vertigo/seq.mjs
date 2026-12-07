// Drives VERTIGO in headless Chrome through a list of steps and photographs it on the way.
//   node art/vertigo/seq.mjs <out-dir> [query] -- step step ...
// steps:  wait:1200   shot:name   js:<expression>   wheel:120   move:x,y   click:x,y   key:ArrowDown
//         film:name,frames,everyMs     a run of shots (name_00.jpg ...)
// x,y are fractions of the window. SIZE=1440x813 SITE=http://localhost:5181 BOOT=5000 MAX=170000 are optional.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const site = process.env.SITE ?? 'http://localhost:5181';
const [W, H] = (process.env.SIZE ?? '1440x813').split('x').map(Number);
const argv = process.argv.slice(2);
const cut = argv.indexOf('--');
const [outDir, query = ''] = argv.slice(0, cut);
const steps = argv.slice(cut + 1);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });

const profile = mkdtempSync(join(tmpdir(), 'vertigo-seq-'));
const chrome = spawn(CHROME, ['--headless=new', '--use-angle=metal', '--hide-scrollbars', '--no-first-run', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${W},${H}`, 'about:blank']);
const closed = new Promise((r) => chrome.on('close', r));
// never hang: a page that stops answering ends the run (MAX, in ms)
setTimeout(() => { console.error('! timed out'); chrome.kill('SIGKILL'); process.exit(2); }, +(process.env.MAX ?? 170000)).unref();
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
    if (m.method === 'Runtime.exceptionThrown') console.warn(`! ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`);
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) console.warn(`! ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) console.warn(`! ${m.params.response.status} ${m.params.response.url}`);
    const p = pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    if (m.error) p.fail(new Error(m.error.message)); else p.ok(m.result);
  };
  const send = (method, params = {}) => new Promise((ok, fail) => { pending.set(++id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); });
  const shot = async (name) => {
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    writeFileSync(join(outDir, `${name}.jpg`), Buffer.from(data, 'base64'));
  };
  await send('Runtime.enable'); await send('Network.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: +(process.env.DPR ?? 1), mobile: W < 700 });
  if (W < 700) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url: `${site}/vertigo/${query ? `?${query}` : ''}` });
  await wait(+(process.env.BOOT ?? 5000));
  for (const step of steps) {
    const c = step.indexOf(':');
    const kind = step.slice(0, c), arg = step.slice(c + 1);
    if (kind === 'wait') await wait(+arg);
    else if (kind === 'shot') { await shot(arg); console.log('shot', arg); }
    else if (kind === 'film') {
      const [name, n, every] = arg.split(',');
      for (let i = 0; i < +n; i++) { const t = Date.now(); await shot(`${name}_${String(i).padStart(2, '0')}`); await wait(Math.max(0, +every - (Date.now() - t))); }
      console.log('film', name, n);
    } else if (kind === 'js') {
      const r = await send('Runtime.evaluate', { expression: `(async()=>{${arg.includes('return') ? arg : `return (${arg})`}})()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) console.warn('! js:', r.exceptionDetails.exception?.description);
      else if (r.result?.value !== undefined) console.log('js', JSON.stringify(r.result.value));
    } else if (kind === 'wheel') await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W / 2, y: H / 2, deltaX: 0, deltaY: +arg });
    else if (kind === 'move' || kind === 'click') {
      const [x, y] = arg.split(',').map(Number);
      const at = { x: Math.round(x * W), y: Math.round(y * H) };
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
      if (kind === 'click') {
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at, button: 'left', clickCount: 1 });
      }
    } else if (kind === 'key') {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: arg, code: arg });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: arg, code: arg });
    }
  }
  ws.close();
} catch (err) {
  console.error(err); process.exitCode = 1;
} finally {
  chrome.kill();
  await Promise.race([closed, wait(2500)]);
  chrome.kill('SIGKILL');                       // a Chrome that is playing a film can ignore the polite request
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  process.exit();
}
