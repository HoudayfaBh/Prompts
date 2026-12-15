// Sends designs to Promptinspo, where each arrives as a Draft for an Admin
// to check and publish, or as an update waiting over one already there.
//
// node scripts/publish.mjs pigment            send one design (or several)
// node scripts/publish.mjs --all              send every design the library lists
// node scripts/publish.mjs --dry-run pigment  show what would be sent; send nothing
//
// The site's address and the Publishing key are read from .env.promptinspo
// (PROMPTINSPO_SITE, PROMPTINSPO_KEY), which git ignores. The key is never printed.
// Needs the network, and zip for the Source code (macOS has it).
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { run } from './publish/run.mjs';

const file = new URL('../.env.promptinspo', import.meta.url);
const env = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
for (const name of ['PROMPTINSPO_SITE', 'PROMPTINSPO_KEY']) if (process.env[name]) env[name] = process.env[name];

process.exitCode = await run(process.argv.slice(2), { env });
