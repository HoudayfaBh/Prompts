// Sends one gathered design to Promptinspo with a Publishing key: start the
// upload, put each file straight into the store, confirm. Its publishing
// reference (docs/publishing-api.md in the Promptinspo repository) says
// what each answer means. A new address arrives as a Draft; a Draft sent
// again is replaced; a Published or Unpublished design gets an update an
// Admin approves.
import { readFileSync } from 'node:fs';
import { requestBody } from './gather.mjs';
import { shown, size } from './paths.mjs';

const sleep = (seconds) => new Promise((r) => setTimeout(r, seconds * 1000));

/** A design that could not be sent. `stop`: no other design would get through either. */
export class SendError extends Error {
  constructor(message, { stop = false } = {}) {
    super(message);
    this.stop = stop;
  }
}

/** Where each detail comes from, to say where to fix it. */
const sourceOf = (slug) => ({
  slug: 'heroes.mjs',
  name: `the <title> of site/${slug}/index.html`,
  description: `site/${slug}/index.html, <meta name="description">`,
  themeColor: `site/${slug}/index.html, <meta name="theme-color">`,
  type: 'catalog/designs.mjs', industry: 'catalog/designs.mjs', styles: 'catalog/designs.mjs', access: 'catalog/designs.mjs',
  colors: 'catalog/colors.json, written by python3 scripts/colors.py',
  builtWith: `found in the code of site/${slug}`,
  prompt: `catalog/prompts/${slug}.md`,
  backgrounds: 'catalog/backgrounds.json, written by python3 scripts/backgrounds.py',
});

const NETWORK = 'The kit needs the network to send to Promptinspo and its store. Check the connection; in a sandbox (Codex blocks the network by default), allow network access for this command.';

/**
 * Sends `design` (from gather) and returns what became of it:
 * { state: 'draft' | 'update-waiting', existing?, replacedDraft?, link }.
 * Throws a SendError that says what was refused and where to fix it.
 */
export async function send(design, { site, key, fetch = globalThis.fetch, wait = sleep, say = () => {} }) {
  const door = `${site}/api/publishing`;
  const body = JSON.stringify(requestBody(design));

  /**
   * A request to the door, waiting out the limit and trying a fault or a
   * lost connection again: every request is safe to repeat (the reference).
   */
  async function call(method, path, payload) {
    for (let faults = 0, drops = 0, limits = 0; ; ) {
      let res;
      try {
        res = await fetch(`${door}${path}`, {
          method,
          headers: { Authorization: `Bearer ${key}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
          body: payload,
        });
      } catch (err) {
        if (drops++ < 2) { await wait(2 ** drops); continue; }
        throw new SendError(`Could not reach ${site} (${reason(err)}). ${NETWORK}`, { stop: true });
      }
      const answer = await res.json().catch(() => null);
      if (res.ok) return answer;
      if (res.status === 429 && limits++ < 10) {
        const given = Number(answer?.retryAfterSeconds ?? res.headers.get('retry-after'));
        const seconds = Number.isFinite(given) && given > 0 ? Math.min(given, 120) : 60;
        say(`Promptinspo's limit of requests a minute is reached: waiting ${seconds} seconds.`);
        await wait(seconds);
        continue;
      }
      if (res.status >= 500 && faults++ < 3) {
        await wait(2 ** faults);
        continue;
      }
      throw refused(res.status, answer);
    }
  }

  function refused(status, answer) {
    const code = answer?.error;
    if (status === 401) {
      return new SendError(`Promptinspo refused the key (PROMPTINSPO_KEY in .env.promptinspo): it is unknown, revoked, or its Admin is no longer one. An Admin makes a new one at ${site}/admin/keys.`, { stop: true });
    }
    if (status === 404) {
      return new SendError(`${site} has no publishing door at /api/publishing. Check PROMPTINSPO_SITE in .env.promptinspo.`, { stop: true });
    }
    if (status === 429) return new SendError('Promptinspo kept refusing requests as too many. Wait a few minutes and send it again.', { stop: true });
    if (code === 'details') {
      const where = sourceOf(design.slug);
      const lines = Object.entries(answer.errors ?? {}).map(([field, sentence]) => `  ${field}: ${sentence}${where[field] ? ` (${where[field]})` : ''}`);
      return new SendError(`Promptinspo refused these details:\n${lines.join('\n')}`);
    }
    if (code === 'files') {
      const lines = (answer.problems ?? []).map((p) => {
        const f = local(p);
        return `  ${p.message ?? `${p.role}: ${p.problem}`}${f ? ` (${shown(f.path)})` : ''}`;
      });
      return Object.assign(new SendError(`Promptinspo refused these files:\n${lines.join('\n')}`), { problems: answer.problems ?? [] });
    }
    if (code === 'too-large') return new SendError(`Promptinspo refused the request as too large: ${answer.message ?? ''} The Prompt may be at most 100,000 characters.`);
    if (code === 'upload-gone') return new SendError('Promptinspo no longer keeps this upload. Send the design again.');
    if (code === 'bad-request') return new SendError(`Promptinspo could not read the request${answer.message ? ` (${answer.message})` : ''}. The kit needs fixing.`);
    if (status >= 500) return new SendError(`Promptinspo had a fault (${status}) and did not take the design. Try again later.`);
    return new SendError(`Promptinspo answered ${status}${code ? ` (${code})` : ''}${answer?.message ? `: ${answer.message}` : ''}.`);
  }

  /** The file on disk a permission or a refusal names, by its role and its Background's place. */
  const local = ({ role, background }) => (background === undefined ? design.files : design.backgrounds[background]?.files ?? [])
    .find((f) => f.role === role);
  const same = (a, b) => a.role === b.role && a.background === b.background;
  const fileOf = (permission) => {
    const f = permission && local(permission);
    if (!f) throw new SendError('Promptinspo answered with a file the kit did not send. The kit needs fixing.');
    return f;
  };

  /** Puts one file in the store: null when the store took it, else its status. */
  async function put(permission) {
    const f = fileOf(permission);
    for (let drops = 0; ; drops++) {
      try {
        const res = await fetch(permission.url, { method: permission.method, headers: permission.headers, body: readFileSync(f.path) });
        return res.ok ? null : res.status;
      } catch (err) {
        if (drops < 2) { await wait(2 ** (drops + 1)); continue; }
        throw new SendError(`Could not reach Promptinspo's store (${reason(err)}). ${NETWORK}`, { stop: true });
      }
    }
  }

  /** Puts the files asked for, with fresh permissions for any the store did not take. */
  async function putAll(uploadId, wanted) {
    let todo = wanted;
    for (let attempt = 0; todo.length; attempt++) {
      const failed = [];
      for (const p of todo) {
        const status = await put(p);
        if (status !== null) failed.push({ ...p, status });
      }
      if (!failed.length) return;
      if (attempt === 2) {
        throw new SendError(`The store did not take ${failed.map((p) => `${shown(fileOf(p).path)} (answer ${p.status})`).join(', ')}. Try again later.`);
      }
      const fresh = (await call('POST', `/uploads/${uploadId}/permissions`)).files;
      todo = failed.map((p) => fresh.find((q) => same(p, q)) ?? p);
    }
  }

  const start = await call('POST', '/uploads', body);
  const all = [...design.files, ...design.backgrounds.flatMap((b) => b.files)];
  say(`uploading ${all.length} files (${size(all.reduce((n, f) => n + f.byteSize, 0))})`);
  await putAll(start.uploadId, start.files);

  let state;
  try {
    state = await call('POST', `/uploads/${start.uploadId}/confirm`, body);
  } catch (err) {
    // A file the store does not hold after all: send it again, then confirm again.
    const lost = err.problems?.length && err.problems.every((p) => ['not-uploaded', 'not-as-declared'].includes(p.problem));
    if (!lost) throw err;
    const fresh = (await call('POST', `/uploads/${start.uploadId}/permissions`)).files;
    await putAll(start.uploadId, fresh.filter((p) => err.problems.some((q) => same(p, q))));
    state = await call('POST', `/uploads/${start.uploadId}/confirm`, body);
  }

  const existing = state.existing ?? start.existing;
  if (state.state === 'update-waiting') {
    return { state: state.state, existing, link: existing?.id ? `${site}/admin/designs/${existing.id}/update` : `${site}/admin?state=update-waiting` };
  }
  if (existing?.state === 'draft') return { state: state.state, existing, replacedDraft: true, link: `${site}/admin/designs/${existing.id}` };
  return { state: state.state, link: `${site}/admin?state=draft` };
}

/** Why a request did not get through, in a few words. */
function reason(err) {
  const code = err?.cause?.code ?? err?.code;
  return code ? `${code}` : (err?.cause?.message ?? err?.message ?? 'no answer');
}
