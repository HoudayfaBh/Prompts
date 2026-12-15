# Agent instructions

## Publishing a design to Promptinspo

"Publish <design>" means: send that design to Promptinspo with the publish kit. It is separate from git, npm and the site's own build; pushing or deploying sends nothing to Promptinspo.

1. Find the design's folder name (its slug, as listed in `heroes.mjs`): "publish Pigment" is `pigment`, "publish Mono & Co." is `mono`. If the name matches no design, or several, ask which one.
2. Run, from the repository's root:
   - one or more designs: `node scripts/publish.mjs pigment` (several: `node scripts/publish.mjs pigment linea`)
   - "publish all" or "publish everything": `node scripts/publish.mjs --all`
   - "check", "what would be sent", "dry run": add `--dry-run`. It sends nothing and needs no network.
3. The kit needs the network to reach Promptinspo and its store, and writes the Source code zip under `node_modules/.cache`. In Codex, whose sandbox blocks the network, run it with network access and write access to this repository: ask for them when you run it.
4. Tell the user what the kit printed for each design, in plain words:
   - **arrived as a Draft**: it waits in Promptinspo's admin, where an Admin checks it and publishes it. Give the link it printed.
   - **an update waits**: the design was already on Promptinspo; nothing public changes until an Admin approves the update at the link printed.
   - **note**: worth knowing, nothing to fix now (a placeholder Prompt, no Preview video).
   - **problem** or **not sent**: say what is wrong and in which file, as the kit says it. Offer to fix it, and change the files only when the user says yes; then send the design again.

Sending a design again is safe: a Draft is replaced, and a published design gets a fresh update waiting.

The site's address and the Publishing key are in `.env.promptinspo` (`PROMPTINSPO_SITE`, `PROMPTINSPO_KEY`), which git ignores. Leave the key out of everything you print, write or commit. If the kit says the file or the key is missing or refused, say so; an Admin makes a new key in Promptinspo's admin, at `/admin/keys`.

The kit's tests: `npm test`.
