import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as cat from '../../catalog/designs.mjs';
import { slugs } from '../../heroes.mjs';
import { SendError } from './send.mjs';
import { run } from './run.mjs';

const KEY = `pik_${'s'.repeat(43)}`;
const env = { PROMPTINSPO_SITE: 'http://localhost:3000', PROMPTINSPO_KEY: KEY };

/** A design as gather makes it, without reading the repository. */
const gathered = (slug, more = {}) => cat.hidden.includes(slug)
  ? { slug, skipped: 'it is hidden in catalog/designs.mjs' }
  : {
    slug,
    details: { slug, name: slug.toUpperCase(), description: '', themeColor: '#112233', type: 'landing', industry: 'culture', styles: [], colors: [], builtWith: [], access: 'premium', prompt: 'x' },
    files: [{ role: 'cover', contentType: 'image/webp', byteSize: 1000, width: 1600, height: 1000, path: `site/public/covers/${slug}.webp` }],
    backgrounds: [],
    problems: [],
    notes: [],
    ...more,
  };

/** Runs the command, with what it printed and what it sent. */
async function command(args, { environment = env, gather = (s) => gathered(s), send = async () => ({ state: 'draft', link: 'http://localhost:3000/admin?state=draft' }) } = {}) {
  const lines = [];
  const sent = [];
  const code = await run(args, {
    env: environment,
    gather,
    send: async (design, options) => { sent.push({ design, options }); return send(design, options); },
    print: (line = '') => lines.push(line),
  });
  return { code, out: lines.join('\n'), sent };
}

test('one design is sent with the key and site from the settings, and said to be a Draft', async () => {
  const { code, out, sent } = await command(['pigment']);
  assert.equal(code, 0);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].design.slug, 'pigment');
  assert.equal(sent[0].options.key, KEY);
  assert.equal(sent[0].options.site, 'http://localhost:3000');
  assert.match(out, /pigment: arrived as a Draft/);
  assert.ok(!out.includes(KEY));
});

test('a name is taken whatever its case', async () => {
  const { sent } = await command(['Pigment']);
  assert.equal(sent[0].design.slug, 'pigment');
});

test('a design already Published is said to wait for approval, with the link', async () => {
  const { out } = await command(['pigment'], {
    send: async () => ({ state: 'update-waiting', existing: { id: 'd-1', name: 'PIGMENT', state: 'published' }, link: 'http://localhost:3000/admin/designs/d-1/update' }),
  });
  assert.match(out, /update waits over the published design PIGMENT/i);
  assert.match(out, /admin\/designs\/d-1\/update/);
});

test('a dry run sends nothing, needs no key, and lists what would be sent', async () => {
  const { code, out, sent } = await command(['--dry-run', 'pigment'], {
    environment: {},
    gather: (s) => gathered(s, { notes: ['No Preview video: the Cover stands in for it.'] }),
  });
  assert.equal(code, 0);
  assert.equal(sent.length, 0);
  assert.match(out, /pigment: would send/);
  assert.match(out, /cover\s+site\/public\/covers\/pigment\.webp\s+1600×1000/);
  assert.match(out, /the Cover stands in/);
  assert.match(out, /nothing was sent/i);
});

test('without settings, it says which file to write and what to put in it, and sends nothing', async () => {
  const { code, out, sent } = await command(['pigment'], { environment: {} });
  assert.equal(code, 1);
  assert.equal(sent.length, 0);
  assert.match(out, /\.env\.promptinspo/);
  assert.match(out, /PROMPTINSPO_SITE=/);
  assert.match(out, /PROMPTINSPO_KEY=/);
});

test('a key that is not a Publishing key is refused without showing it', async () => {
  const { code, out } = await command(['pigment'], { environment: { ...env, PROMPTINSPO_KEY: 'sk_test_secret' } });
  assert.equal(code, 1);
  assert.match(out, /pik_/);
  assert.ok(!out.includes('sk_test_secret'));
});

test('a key is never sent over plain http except to this computer', async () => {
  const { code, out, sent } = await command(['pigment'], { environment: { ...env, PROMPTINSPO_SITE: 'http://promptinspo.example' } });
  assert.equal(code, 1);
  assert.equal(sent.length, 0);
  assert.match(out, /https/);
});

test('all designs: each is sent once, hidden ones skipped, and the summary lists sent, skipped and failed', async () => {
  const broken = slugs.find((s) => !cat.hidden.includes(s) && s !== 'pigment');
  const { code, out, sent } = await command(['--all'], {
    gather: (s) => (s === broken ? gathered(s, { problems: ['The description is 516 characters; Promptinspo takes at most 400.'] }) : gathered(s)),
    send: async (design) => (design.slug === 'pigment'
      ? { state: 'update-waiting', existing: { id: 'd-1', name: 'PIGMENT', state: 'published' }, link: 'x' }
      : { state: 'draft', link: 'y' }),
  });
  assert.equal(code, 1);
  const listed = slugs.filter((s) => !cat.hidden.includes(s));
  assert.equal(sent.length, listed.length - 1);
  assert.match(out, new RegExp(`Sent: ${listed.length - 1}`));
  assert.match(out, new RegExp(`Skipped: ${cat.hidden.length}`));
  for (const hidden of cat.hidden) assert.match(out, new RegExp(`${hidden}`));
  assert.match(out, /Failed: 1/);
  assert.match(out, new RegExp(`${broken}: The description is 516 characters`));
});

test('when the key is refused, the rest are not tried and are listed as not sent', async () => {
  const { code, out, sent } = await command(['pigment', 'chronos', 'linea'], {
    send: async () => { throw new SendError('Promptinspo refused the key.', { stop: true }); },
  });
  assert.equal(code, 1);
  assert.equal(sent.length, 1);
  assert.match(out, /Promptinspo refused the key/);
  assert.match(out, /Not tried: 2 \(chronos, linea\)/);
});

test('a design that fails does not stop the others', async () => {
  const { code, out, sent } = await command(['pigment', 'chronos'], {
    send: async (design) => { if (design.slug === 'pigment') throw new SendError('Promptinspo refused these details:\n  styles: Pick from the list.'); return { state: 'draft', link: 'y' }; },
  });
  assert.equal(code, 1);
  assert.equal(sent.length, 2);
  assert.match(out, /Sent: 1/);
  assert.match(out, /Failed: 1/);
});

test('with no design named, it says how to use it', async () => {
  const { code, out, sent } = await command([]);
  assert.equal(code, 1);
  assert.equal(sent.length, 0);
  assert.match(out, /node scripts\/publish\.mjs <design>/);
  assert.match(out, /--all/);
  assert.match(out, /--dry-run/);
});

test('a fault in the kit on one design is reported, and the others still go', async () => {
  const { code, out, sent } = await command(['pigment', 'chronos'], {
    send: async (design) => { if (design.slug === 'pigment') throw new TypeError('boom'); return { state: 'draft', link: 'y' }; },
  });
  assert.equal(code, 1);
  assert.equal(sent.length, 2);
  assert.match(out, /pigment: not sent\. The kit failed on it: boom/);
  assert.match(out, /chronos: arrived as a Draft/);
});
