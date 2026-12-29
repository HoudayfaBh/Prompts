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

The site is https://promptinspo.com (its admin: https://promptinspo.com/admin). Older notes name it `https://promptinspo.vercel.app`: read those links with the new start.

The site's address and the Publishing key are in `.env.promptinspo` (`PROMPTINSPO_SITE`, `PROMPTINSPO_KEY`), which git ignores. Leave the key out of everything you print, write or commit. If the kit says the file or the key is missing or refused, say so; an Admin makes a new key in Promptinspo's admin, at `/admin/keys`.

## Adding a Prompt or a Preview video to a design

The kit always sends the whole design, so to add or change one part, put it in its place and publish the design again:

- **A Prompt** ("add this prompt to pigment", "here is the prompt for pigment"): write the Prompt the user gives into `catalog/prompts/<slug>.md`, replacing what is there (often the "Prompt coming soon" placeholder), then run `node scripts/publish.mjs <slug>`. Promptinspo publishes a design only with a real Prompt of 1,280 characters or more.
- **A Preview video** ("add this video to pigment"): copy it to `site/public/previews/<slug>.mp4` (MP4, at most 25 MB), then publish. Optional, beside it: `<slug>.webm`, the same clip as WebM, sent only with the MP4; and `<slug>.webp`, the picture shown before the video plays (without it, the Cover is used).

Keep the video in the repository: a design sent without its video loses the Preview on Promptinspo.

Put the best recording there and leave the compressing to the kit. Before it sends a video, the kit makes lighter copies that look the same: the whole video at full size, that again for each faster speed an opened design may play at (one and a half times and twice as fast), and the whole video as loops for the library's cards, which play by themselves. A card shows the whole recording, from its first second to its last. Phones are the exception: where the whole loop would weigh more than 16 MB, the kit makes one more loop for phones, which shows the recording from its start for as long as fits in that weight, and Promptinspo plays it on phones only. The loops are made for three speeds: as filmed, one and a half times as fast, and twice as fast. Promptinspo's admin picks one speed for every card (twice as fast unless changed), and a card brings in only that speed's file. Each loop is made at two sizes: 960 pixels wide, and 480 pixels wide for the cards of ordinary screens, which show no more pixels than that; Promptinspo plays the smaller one only there. So one video is sent with up to nine loops, and up to two faster copies at full size, which an opened design plays where the admin picks that speed for opened designs. A loop is sent only where it looks the same as the recording played that fast and is clearly lighter than it; where none is, the card plays the recording itself at that speed, which looks the same and loads more. The two faster copies follow the same rule for an opened design. Where a full-size copy would not be clearly lighter, the recording goes as it was filmed, with a note written into its header so that browsers play it on after waiting for more of it (`scripts/publish/plays-on.mjs`); no picture is changed. So record what a card should show, with the best of it first: every second plays on a computer's card, a longer or busier recording makes heavier loops, which start later on a slow line, and on a phone a long or busy one is cut off where its loop reaches that weight. This takes ten to fifteen minutes the first time for each video, so let the command run; the copies are then kept in `node_modules/.cache` and the originals are never changed. It uses the ffmpeg that `npm install` brings: if the kit says ffmpeg is missing, run `npm install` and publish again.

The kit's tests: `npm test`.

## The address of files that Prompts link to

Every file link in a Prompt starts with `https://assets.promptinspo.com`, as in `https://assets.promptinspo.com/pop/mango-5.webp`. It replaced the bucket's `https://pub-….r2.dev` address on 2026-12-29, in every Prompt here and on the live site; folders and file names stayed the same.

`node scripts/prompts/finish.mjs <slug>` fills these links in from `backup/media.json`, and `backup/upload.mjs` records new files under the same start (`R2_PUBLIC_BASE_URL` in `.env.local`). Keep the `r2.dev` address switched on in Cloudflare: Prompts copied before the change still load from it.
