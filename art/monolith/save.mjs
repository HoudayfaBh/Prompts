// Receives files posted by the bake page and by render captures:  node art/monolith/save.mjs
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
createServer((req, res) => {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', '*');
  if (req.method !== 'POST') return res.end('ok');
  const to = normalize(new URL(req.url, 'http://x').searchParams.get('to') ?? '');
  if (!to || to.startsWith('..') || !/^(site\/public\/monolith|art\/monolith)\//.test(to)) { res.statusCode = 400; return res.end('no'); }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => { const f = join(root, to); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, Buffer.concat(chunks)); console.log('saved', to, Buffer.concat(chunks).length); res.end('saved'); });
}).listen(4188, () => console.log('save server on 4188'));
