import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { requestBody } from './gather.mjs';
import { send } from './send.mjs';

const SITE = 'http://localhost:3000';
const KEY = `pik_${'k'.repeat(43)}`;
const dir = mkdtempSync(join(tmpdir(), 'publish-test-'));
after(() => rmSync(dir, { recursive: true, force: true }));

/** A small design on disk, as gather makes it. */
function design() {
  const put = (name, bytes) => { const path = join(dir, name); writeFileSync(path, Buffer.alloc(bytes, name)); return path; };
  return {
    slug: 'demo',
    details: {
      slug: 'demo', name: 'DEMO', description: 'A demo.', themeColor: '#112233', type: 'landing', industry: 'culture',
      styles: [], colors: [], builtWith: ['TypeScript'], access: 'premium', prompt: 'x'.repeat(2000),
    },
    files: [
      { role: 'cover', contentType: 'image/webp', byteSize: 30, width: 1600, height: 1000, path: put('cover.webp', 30) },
      { role: 'cover-small', contentType: 'image/webp', byteSize: 20, width: 800, height: 500, path: put('cover-800.webp', 20) },
      { role: 'source-code', contentType: 'application/zip', byteSize: 40, path: put('demo.zip', 40) },
    ],
    backgrounds: [{ name: 'Dusk', files: [
      { role: 'background-preview', contentType: 'image/webp', byteSize: 11, width: 900, height: 500, path: put('dusk-thumb.webp', 11) },
      { role: 'background-picture', contentType: 'image/webp', byteSize: 12, width: 1800, height: 1000, path: put('dusk.webp', 12) },
    ] }],
    problems: [],
    notes: [],
  };
}

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

/**
 * Promptinspo's publishing door and its store, as the reference describes
 * them. `existing` is the Design already at the address; `interrupt` may
 * answer a request in the door's place.
 */
function door({ existing, interrupt = () => null } = {}) {
  const calls = [];
  const stored = new Map();
  let uploads = 0;
  let permits = 0;
  const permissions = (id, body) => [
    ...body.files.map((f) => ({ role: f.role, method: 'PUT', url: `https://store.test/${id}/${permits}/${f.role}`, headers: { 'Content-Type': f.contentType } })),
    ...body.backgrounds.flatMap((b, i) => b.files.map((f) => ({ role: f.role, background: i, method: 'PUT', url: `https://store.test/${id}/${permits}/${i}-${f.role}`, headers: { 'Content-Type': f.contentType } }))),
  ];
  let started;
  const fetch = async (url, init = {}) => {
    const call = { url: String(url), method: init.method ?? 'GET', headers: init.headers ?? {}, body: init.body };
    calls.push(call);
    const early = interrupt(call, calls);
    if (early) return early;
    if (call.url.startsWith('https://store.test/')) {
      stored.set(call.url.split('/').slice(5).join('/'), Buffer.from(call.body).length);
      return new Response(null, { status: 200 });
    }
    assert.equal(call.headers.Authorization, `Bearer ${KEY}`);
    const path = call.url.slice(`${SITE}/api/publishing`.length);
    if (call.method === 'POST' && path === '/uploads') {
      started = JSON.parse(call.body);
      const id = `u${++uploads}`;
      return json(201, { uploadId: id, files: permissions(id, started), ...(existing ? { existing } : {}) });
    }
    if (call.method === 'POST' && path.endsWith('/permissions')) {
      permits += 1;
      return json(200, { uploadId: path.split('/')[2], files: permissions(path.split('/')[2], started) });
    }
    if (call.method === 'POST' && path.endsWith('/confirm')) {
      assert.deepEqual(JSON.parse(call.body), started);
      const missing = [
        ...started.files.filter((f) => stored.get(f.role) !== f.byteSize).map((f) => ({ role: f.role, problem: 'not-uploaded', message: 'Upload it.' })),
        ...started.backgrounds.flatMap((b, i) => b.files.filter((f) => stored.get(`${i}-${f.role}`) !== f.byteSize)
          .map((f) => ({ role: f.role, background: i, problem: 'not-uploaded', message: `Background ${i + 1}: Upload it.` }))),
      ];
      if (missing.length) return json(422, { error: 'files', problems: missing });
      return existing && existing.state !== 'draft'
        ? json(200, { state: 'update-waiting', slug: started.details.slug, existing })
        : json(200, { state: 'draft', slug: started.details.slug });
    }
    return json(404, { error: 'not-found' });
  };
  return { fetch, calls, stored };
}

const options = (fake, more = {}) => ({ site: SITE, key: KEY, fetch: fake.fetch, wait: async () => {}, ...more });

test('a new design is started, each file is put in the store, and the upload is confirmed as a Draft', async () => {
  const fake = door();
  const sent = design();
  const result = await send(sent, options(fake));
  assert.equal(result.state, 'draft');
  assert.match(result.link, /\/admin\?state=draft$/);

  const [start] = fake.calls;
  assert.equal(start.url, `${SITE}/api/publishing/uploads`);
  assert.deepEqual(JSON.parse(start.body), requestBody(sent));
  const puts = fake.calls.filter((c) => c.method === 'PUT');
  assert.equal(puts.length, 5);
  for (const put of puts) {
    assert.deepEqual(Object.keys(put.headers), ['Content-Type']);
    assert.ok(!put.url.includes(KEY));
  }
  assert.equal(fake.calls.at(-1).url, `${SITE}/api/publishing/uploads/u1/confirm`);
});

test('a design already Published becomes an update waiting, with a link to compare it', async () => {
  const fake = door({ existing: { id: 'd-1', name: 'DEMO', state: 'published' } });
  const result = await send(design(), options(fake));
  assert.equal(result.state, 'update-waiting');
  assert.deepEqual(result.existing, { id: 'd-1', name: 'DEMO', state: 'published' });
  assert.equal(result.link, `${SITE}/admin/designs/d-1/update`);
});

test('a Draft sent again replaces it, with a link to the Draft', async () => {
  const fake = door({ existing: { id: 'd-2', name: 'DEMO', state: 'draft' } });
  const result = await send(design(), options(fake));
  assert.equal(result.state, 'draft');
  assert.equal(result.replacedDraft, true);
  assert.equal(result.link, `${SITE}/admin/designs/d-2`);
});

test('over the limit of requests a minute, it waits as long as asked, then goes on', async () => {
  const waited = [];
  const said = [];
  let refused = false;
  const fake = door({ interrupt: (call) => {
    if (call.url.endsWith('/uploads') && !refused) {
      refused = true;
      return json(429, { error: 'too-many-requests', retryAfterSeconds: 7 }, { 'Retry-After': '7' });
    }
    return null;
  } });
  const result = await send(design(), options(fake, { wait: async (s) => { waited.push(s); }, say: (m) => said.push(m) }));
  assert.equal(result.state, 'draft');
  assert.deepEqual(waited, [7]);
  assert.ok(said.some((m) => /7 seconds/.test(m)));
});

test('a file the store did not take is sent again with fresh permissions', async () => {
  let failed = false;
  const fake = door({ interrupt: (call) => {
    if (call.method === 'PUT' && call.url.endsWith('/source-code') && !failed) {
      failed = true;
      return new Response('slow down', { status: 503 });
    }
    return null;
  } });
  const result = await send(design(), options(fake));
  assert.equal(result.state, 'draft');
  assert.equal(fake.calls.filter((c) => c.url.endsWith('/permissions')).length, 1);
  assert.equal(fake.calls.filter((c) => c.method === 'PUT' && c.url.endsWith('/source-code')).length, 2);
});

test('a file the store lost by the confirm is sent again, and the upload confirmed again', async () => {
  let dropped = false;
  const fake = door({ interrupt: (call) => {
    if (call.method === 'PUT' && call.url.endsWith('/0-background-picture') && !dropped) {
      dropped = true;
      return new Response(null, { status: 200 }); // answered, but never kept
    }
    return null;
  } });
  const result = await send(design(), options(fake));
  assert.equal(result.state, 'draft');
  assert.equal(fake.calls.filter((c) => c.url.endsWith('/confirm')).length, 2);
});

test('details Promptinspo refuses are named, each with where to fix it', async () => {
  const fake = door({ interrupt: (call) => (call.url.endsWith('/uploads')
    ? json(422, { error: 'details', errors: { description: 'At most 400 characters.', styles: 'Pick from the list.' } })
    : null) });
  await assert.rejects(send(design(), options(fake)), (err) => {
    assert.equal(err.stop, false);
    assert.match(err.message, /description: At most 400 characters\. \(site\/demo\/index\.html/);
    assert.match(err.message, /styles: Pick from the list\. \(catalog\/designs\.mjs/);
    return true;
  });
});

test('files Promptinspo refuses are named with their place on disk', async () => {
  const fake = door({ interrupt: (call) => (call.url.endsWith('/uploads')
    ? json(422, { error: 'files', problems: [{ role: 'background-picture', background: 0, problem: 'too-large', message: 'Background 1: Too large.' }] })
    : null) });
  await assert.rejects(send(design(), options(fake)), /Background 1: Too large\..*dusk\.webp/s);
});

test('a refused key stops everything, says where the key is kept, and never shows it', async () => {
  const fake = door({ interrupt: () => json(401, { error: 'key-refused', message: 'Refused.' }) });
  await assert.rejects(send(design(), options(fake)), (err) => {
    assert.equal(err.stop, true);
    assert.match(err.message, /\.env\.promptinspo/);
    assert.match(err.message, /\/admin\/keys/);
    assert.ok(!err.message.includes(KEY));
    return true;
  });
});

test('without the network, it says plainly that it needs the network', async () => {
  const fetch = async () => { throw new TypeError('fetch failed', { cause: Object.assign(new Error('getaddrinfo ENOTFOUND localhost'), { code: 'ENOTFOUND' }) }); };
  await assert.rejects(send(design(), { site: SITE, key: KEY, fetch, wait: async () => {} }), (err) => {
    assert.equal(err.stop, true);
    assert.match(err.message, /network/i);
    assert.match(err.message, /sandbox/i);
    assert.ok(!err.message.includes(KEY));
    return true;
  });
});

test('a fault on Promptinspo’s side is tried again', async () => {
  let faults = 0;
  const fake = door({ interrupt: (call) => (call.url.endsWith('/confirm') && faults++ < 2 ? json(500, { error: 'fault' }) : null) });
  const result = await send(design(), options(fake));
  assert.equal(result.state, 'draft');
});

test('an address with no publishing door says to check the site address', async () => {
  const fetch = async () => new Response('<html>Not found</html>', { status: 404 });
  await assert.rejects(send(design(), { site: SITE, key: KEY, fetch, wait: async () => {} }), (err) => {
    assert.equal(err.stop, true);
    assert.match(err.message, /PROMPTINSPO_SITE/);
    return true;
  });
});

test('a connection lost on the way is tried again, the confirm included', async () => {
  let dropped = 0;
  const fake = door();
  const fetch = async (url, init) => {
    if (String(url).endsWith('/confirm') && dropped++ === 0) throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
    return fake.fetch(url, init);
  };
  const result = await send(design(), { site: SITE, key: KEY, fetch, wait: async () => {} });
  assert.equal(result.state, 'draft');
});

test('a limit answer without a readable wait waits a minute, and an endless one stops', async () => {
  const waited = [];
  const fake = door({ interrupt: () => new Response('busy', { status: 429, headers: { 'Retry-After': 'Wed, 21 Oct 2026 07:28:00 GMT' } }) });
  await assert.rejects(send(design(), options(fake, { wait: async (s) => { waited.push(s); } })), (err) => {
    assert.equal(err.stop, true);
    assert.match(err.message, /too many/);
    return true;
  });
  assert.equal(waited.length, 10);
  assert.ok(waited.every((s) => s === 60));
});

test('an answer naming a file it was not sent is refused plainly', async () => {
  const fake = door({ interrupt: (call) => (call.url.endsWith('/uploads')
    ? json(201, { uploadId: 'u9', files: [{ role: 'preview-mp4', method: 'PUT', url: 'https://store.test/u9/0/preview-mp4', headers: {} }] })
    : null) });
  await assert.rejects(send(design(), options(fake)), (err) => {
    assert.equal(err.stop, false);
    assert.match(err.message, /did not send/);
    return true;
  });
});

test('an update waiting without the Design named still links to the updates waiting', async () => {
  const fake = door({ interrupt: (call) => (call.url.endsWith('/confirm') ? json(200, { state: 'update-waiting', slug: 'demo' }) : null) });
  const result = await send(design(), options(fake));
  assert.equal(result.link, `${SITE}/admin?state=update-waiting`);
});
