// Serves dist/ at http://localhost:4100 (PORT to change it).
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { root } from './projects.mjs';

const dist = join(root, 'dist');
const port = Number(process.env.PORT) || 4100;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary',
};
const stat = (f) => statSync(f, { throwIfNoEntry: false });

const server = createServer((req, res) => {
  const end = (code, headers) => res.writeHead(code, headers).end();
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { return end(400); }
  let file = join(dist, path);
  if (path.includes('\0') || (file !== dist && !file.startsWith(dist + sep))) return end(404);
  let s = stat(file);
  if (s?.isDirectory()) {
    if (!path.endsWith('/')) return end(301, { location: `/${path.replace(/^\/+/, '')}/` });
    file = join(file, 'index.html');
    s = stat(file);
  }
  if (!s?.isFile()) return end(404);
  res.writeHead(200, {
    'content-type': types[extname(file)] ?? 'application/octet-stream',
    'content-length': s.size,
    'cache-control': 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
});

if (!stat(join(dist, 'index.html'))) {
  console.error('Nothing built yet. Run: npm run build');
  process.exit(1);
}
server.on('error', (e) => { console.error(e.message); process.exit(1); });
server.listen(port, 'localhost', () => console.log(`http://localhost:${port}`));
