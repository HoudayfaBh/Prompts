// The publish command: which designs to send, the settings to send them
// with, and what became of each. See scripts/publish.mjs.
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cat from '../../catalog/designs.mjs';
import { slugs } from '../../heroes.mjs';
import { gather as gatherDesign } from './gather.mjs';
import { send as sendDesign } from './send.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const shown = (path) => relative(ROOT, path).replaceAll('\\', '/');

const USAGE = `Sends designs to Promptinspo, where each arrives as a Draft (or as an update
waiting for approval, if it is already published there).

  node scripts/publish.mjs <design> [<design>...]   send these designs
  node scripts/publish.mjs --all                    send every design the library lists
  node scripts/publish.mjs --dry-run <design>|--all show what would be sent; send nothing

The key and the site's address are read from .env.promptinspo.`;

const SETTINGS = `Write them in .env.promptinspo, at the root of this repository (git ignores it):

  PROMPTINSPO_SITE=https://promptinspo.vercel.app
  PROMPTINSPO_KEY=pik_…

An Admin makes the key at <site>/admin/keys; it is shown once.`;

const size = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Runs the command and returns its exit code. */
export async function run(args, { env, gather = gatherDesign, send = sendDesign, print = console.log, wait }) {
  const dryRun = args.includes('--dry-run');
  const all = args.includes('--all');
  const unknown = args.filter((a) => a.startsWith('-') && !['--dry-run', '--all', '--help', '-h'].includes(a));
  const named = [...new Set(args.filter((a) => !a.startsWith('-')).map((a) => a.toLowerCase()))];
  if (args.includes('--help') || args.includes('-h') || unknown.length || (!all && !named.length) || (all && named.length)) {
    if (unknown.length) print(`Unknown option: ${unknown.join(' ')}\n`);
    print(USAGE);
    return args.includes('--help') || args.includes('-h') ? 0 : 1;
  }

  let site;
  let key;
  if (!dryRun) {
    site = (env.PROMPTINSPO_SITE ?? '').trim().replace(/\/+$/, '');
    key = (env.PROMPTINSPO_KEY ?? '').trim();
    const missing = [!site && 'PROMPTINSPO_SITE', !key && 'PROMPTINSPO_KEY'].filter(Boolean);
    if (missing.length) {
      print(`The kit needs ${missing.join(' and ')}. ${SETTINGS}`);
      return 1;
    }
    if (!/^pik_[A-Za-z0-9_-]{43}$/.test(key)) {
      print('PROMPTINSPO_KEY in .env.promptinspo is not a Publishing key: those start with pik_ and are 47 characters long. Copy it again from <site>/admin/keys, or ask an Admin for a new one.');
      return 1;
    }
    let url;
    try { url = new URL(site); } catch { url = null; }
    const local = url && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (!url || !(url.protocol === 'https:' || (url.protocol === 'http:' && local))) {
      print(`PROMPTINSPO_SITE in .env.promptinspo must be the site's address starting with https:// (http:// only for this computer), such as https://promptinspo.vercel.app. It is "${site}".`);
      return 1;
    }
    print(`Sending to ${site}`);
  }

  const order = all ? slugs : named;
  const sent = [];
  const skipped = [];
  const failed = [];
  let stopped = null;
  for (const [i, slug] of order.entries()) {
    const design = gather(slug);
    if (design.skipped) {
      skipped.push({ slug, why: design.skipped });
      print(`${slug}: skipped, ${design.skipped}`);
      continue;
    }
    if (dryRun) {
      describe(design, print);
      if (design.problems.length) failed.push({ slug, why: design.problems.join(' ') });
      else sent.push({ slug, what: 'would send' });
      continue;
    }
    for (const note of design.notes) print(`${slug}: note: ${note}`);
    if (design.problems.length) {
      for (const problem of design.problems) print(`${slug}: problem: ${problem}`);
      failed.push({ slug, why: design.problems.join(' ') });
      print(`${slug}: not sent; fix the problems above and send it again.`);
      continue;
    }
    try {
      const result = await send(design, { site, key, say: (m) => print(`${slug}: ${m}`), ...(wait ? { wait } : {}) });
      if (result.state === 'update-waiting') {
        print(`${slug}: an update waits over the ${result.existing.state} design ${result.existing.name}. Nothing public changes until an Admin approves it: ${result.link}`);
        sent.push({ slug, what: 'update waiting' });
      } else {
        print(`${slug}: arrived as a Draft${result.replacedDraft ? ', in place of the Draft sent before' : ''}. Check it and publish it in the admin: ${result.link}`);
        sent.push({ slug, what: 'Draft' });
      }
    } catch (err) {
      if (err?.stop === undefined) throw err;
      print(`${slug}: not sent. ${err.message}`);
      failed.push({ slug, why: err.message.split('\n')[0] });
      if (err.stop) {
        stopped = order.slice(i + 1).filter((s) => !cat.hidden.includes(s));
        break;
      }
    }
  }

  if (order.length > 1 || dryRun) {
    print('');
    print(`${dryRun ? 'Would send' : 'Sent'}: ${sent.length}${sent.length ? ` (${sent.map((s) => (dryRun ? s.slug : `${s.slug}, ${s.what}`)).join('; ')})` : ''}`);
    print(`Skipped: ${skipped.length}${skipped.length ? ` (${skipped.map((s) => s.slug).join(', ')}: hidden in catalog/designs.mjs)` : ''}`);
    print(`${dryRun ? 'Would fail' : 'Failed'}: ${failed.length}`);
    for (const f of failed) print(`  ${f.slug}: ${f.why}`);
    if (stopped?.length) print(`Not tried: ${stopped.length} (${stopped.join(', ')})`);
  }
  if (dryRun) print('\nThis was a dry run: nothing was sent.');
  return failed.length || stopped?.length ? 1 : 0;
}

/** What a dry run shows of one design. */
function describe(design, print) {
  const d = design.details;
  const dims = (f) => (f.width ? `${f.width}×${f.height}` : '');
  const fileName = (f) => (f.role === 'source-code' ? `${design.slug}.zip (site/${design.slug}, zipped as the library zips it)` : shown(f.path));
  print(`${design.slug}: would send`);
  print(`  ${d.name} · ${d.type} · ${d.industry} · ${d.access === 'free' ? 'Free' : 'Premium'} · theme ${d.themeColor}`);
  print(`  ${d.description || '(no description)'}`);
  print(`  styles: ${d.styles.join(', ') || 'none'} · colours: ${d.colors.join(', ') || 'none'} · built with: ${d.builtWith.join(', ') || 'nothing found'}`);
  print(`  Prompt: ${d.prompt.trim() ? `${d.prompt.length.toLocaleString('en')} characters` : 'none'} (catalog/prompts/${design.slug}.md)`);
  const line = (...parts) => parts.filter(Boolean).join('  ');
  for (const f of design.files) print(`  ${f.role.padEnd(16)}${line(fileName(f), dims(f), size(f.byteSize))}`);
  print(`  ${plural(design.backgrounds.length, 'Background')}`);
  for (const [i, b] of design.backgrounds.entries()) {
    print(`    ${i + 1}. "${b.name}"`);
    for (const f of b.files) print(`       ${f.role.padEnd(20)}${line(shown(f.path), dims(f), size(f.byteSize))}`);
  }
  for (const note of design.notes) print(`  note: ${note}`);
  for (const problem of design.problems) print(`  problem: ${problem}`);
}
