// Copies every media file of the designs into backup/media and lists it in backup/media.json.
// Run from the repository's root: node backup/sync.mjs
// Nothing here is part of the website: the site builds from site/ only.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = join(root, 'site/public');
const store = join(root, 'backup/media');
const listFile = join(root, 'backup/media.json');

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const list = existsSync(listFile) ? JSON.parse(readFileSync(listFile, 'utf8')) : {};
const tally = { added: 0, changed: 0, same: 0, fromGit: 0 };

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = join(dir, e.name);
  if (e.isDirectory()) return walk(p);
  return e.isFile() && e.name !== '.DS_Store' ? [p] : [];
});

const record = (rel, buf) => {
  const hash = sha(buf);
  const old = list[rel];
  // A Higgsfield address belongs to the exact file it was made from.
  const higgsfield = old && old.sha256 === hash ? old.higgsfield ?? null : null;
  if (old && old.sha256 !== hash && old.higgsfield) console.log(`changed since its upload, upload again: ${rel}`);
  list[rel] = { bytes: buf.length, sha256: hash, higgsfield };
};

// 1. Every file now in site/public. APFS clones cost no disk space on this Mac.
for (const file of walk(source)) {
  const rel = relative(source, file);
  const buf = readFileSync(file);
  const dest = join(store, rel);
  if (existsSync(dest) && statSync(dest).size === buf.length && sha(readFileSync(dest)) === sha(buf)) {
    tally.same++;
  } else {
    tally[existsSync(dest) ? 'changed' : 'added']++;
    mkdirSync(dirname(dest), { recursive: true });
    // cp -c makes an APFS clone; Node's own clone flag copies the bytes on macOS.
    execFileSync('cp', ['-c', file, dest]);
  }
  record(rel, buf);
}

// 2. Files git still holds that were since removed from site/public: kept too.
const git = (...a) => execFileSync('git', a, { cwd: root, maxBuffer: 1 << 30 });
const inGit = git('ls-tree', '-r', '-z', '--name-only', 'HEAD', '--', 'site/public').toString().split('\0').filter(Boolean);
for (const path of inGit) {
  const rel = relative('site/public', path);
  if (existsSync(join(source, rel)) || existsSync(join(store, rel))) continue;
  const buf = git('show', `HEAD:${path}`);
  mkdirSync(dirname(join(store, rel)), { recursive: true });
  writeFileSync(join(store, rel), buf);
  record(rel, buf);
  tally.fromGit++;
}

// Nothing is ever deleted from the backup. One file per line, sorted, for readable diffs.
const keys = Object.keys(list).sort();
writeFileSync(listFile, `{\n${keys.map((k) => `${JSON.stringify(k)}: ${JSON.stringify(list[k])}`).join(',\n')}\n}\n`);
console.log(`${keys.length} files listed: ${tally.added} added, ${tally.changed} changed, ${tally.same} unchanged, ${tally.fromGit} restored from git`);
