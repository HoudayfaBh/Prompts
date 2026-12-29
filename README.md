# Promptinspo

Live hero sections in one repo, with a front page to find them.

```bash
npm install
npm run build     # every project + the portal, into dist/
npm start         # http://localhost:4100
```

Work on one project: `npm run dev -w ronin`.

| Folder | Hero |
| --- | --- |
| [ronin](ronin) | The Crimson Ronin |
| [abyss](abyss) | ABYSS |
| [clause](clause) | CLAUSE® |
| [obsidian](obsidian) | OBSIDIAN |
| [marionette](marionette) | Lachesis |
| [surface](site/surface) | Beyond the Surface |
| [terra](site/terra) | TERRA |
| [stride](site/stride) | STRIDE |
| [vista](site/vista) | VISTA |
| [architect](site/architect) | The Architect |
| [unwritten](site/unwritten) | The Unwritten |
| [cartographia](site/cartographia) | Cartographia |
| [solitude](site/solitude) | Solitude |
| [hive](site/hive) | HIVE |
| [folio](site/folio) | Mathurin (the portfolio) |
| [forma](site/forma) | FORMA |
| [chronos](site/chronos) | CHRONOS |
| [singularity](site/singularity) | SINGULARITY |
| [verdant](site/verdant) | VERDANT |
| [passage](site/passage) | PASSAGE |
| [linea](site/linea) | LINEA |
| [pigment](site/pigment) | PIGMENT |
| [unknown](site/unknown) | THE UNKNOWN |
| [vector](site/vector) | VECTOR |
| [below](site/below) | BELOW |
| [musashi](site/musashi) | MUSASHI |
| [singularity-preview](site/singularity-preview) | SINGULARITY PREVIEW |
| [aer](site/aer) | STUDIO AER |
| [prism](site/prism) | PRISM |
| [aurel](site/aurel) | AUREL |
| [sumi](site/sumi) | SUMI |
| [calea](site/calea) | CALÉA |
| [tideline](site/tideline) | TIDELINE |
| [other](site/other) | OTHER |
| [afterhours](site/afterhours) | AFTER HOURS |
| [sillage](site/sillage) | SILLAGE |
| [offseason](site/offseason) | OFFSEASON |
| [underground](site/underground) | UNDERGROUND |
| [uniform](site/uniform) | UNIFORM |
| [altitude](site/altitude) | ALTITUDE |
| [otto](site/otto) | OTTO |
| [district](site/district) | DISTRICT |
| [navarro](site/navarro) | NAVARRO |
| [monolith](site/monolith) | MONOLITH |
| [negative](site/negative) | NEGATIVE |
| [cove](site/cove) | COVE |
| [vault](site/vault) | THE VAULT |
| [elsewhere](site/elsewhere) | ELSEWHERE |
| [vertigo](site/vertigo) | VERTIGO |
| [archive](site/archive) | THE ARCHIVE |
| [deck](site/deck) | DECK |
| [nib](site/nib) | NIB |
| [offpiste](site/offpiste) | OFFPISTE |
| [masa](site/masa) | MASA |
| [pop](site/pop) | POP |
| [crunch](site/crunch) | CRUNCH |
| [heat](site/heat) | HEAT |
| [playroom](site/playroom) | PLAYROOM |
| [mochi](site/mochi) | MOCHI |
| [wick](site/wick) | WICK |
| [signal](site/signal) | SIGNAL |
| [otherworld](site/otherworld) | OTHERWORLD |
| [amplify](site/amplify) | AMPLIFY |
| [pelagic](site/pelagic) | PELAGIC |
| [motive](site/motive) | MOTIVE |
| [static](site/static) | STATIC |
| [invasion](site/invasion) | INVASION |
| [leeward](site/leeward) | LEEWARD |
| [quell](site/quell) | QUELL |
| [shift](site/shift) | SHIFT |
| [resonance](site/resonance) | RESONANCE |
| [momentum](site/momentum) | MOMENTUM |
| [mono](site/mono) | MONO & CO. |
| [forma-agency](site/forma-agency) | FORMA Agency |
| [studio04](site/studio04) | STUDIO 04 |
| [velo](site/velo) | VELO |
| [hollis](site/hollis) | HOLLIS |
| [lull](site/lull) | LULL |
| [aftertaste](site/aftertaste) | AFTERTASTE |

## Add a hero

1. Put the Vite project in its own folder and add it to `workspaces` in `package.json`. That list is also the order on the front page.
2. Give its `index.html` a `<title>`, a `description` and a `theme-color`. The card is made from them.
3. Load files from `public/` through `import.meta.env.BASE_URL`, not `/`, so they work inside a subfolder.
4. `npm install && npm run build && npm start`, then in another terminal `npm run covers -- <folder>` (Google Chrome required), then `npm run portal`.

`dist/` is plain static files with relative links, so it can be hosted anywhere, including under a subpath.

## Send a design to Promptinspo

`node scripts/publish.mjs <folder>` sends a design to Promptinspo, where it arrives as a Draft to check and publish in the admin (or as an update waiting for approval, if it is already there). It gathers everything itself: the details from the page, `catalog/designs.mjs` and `catalog/colors.json`, the prompt, both covers, the preview video if there is one, the source code zipped as the library zips it, and the backgrounds from `catalog/backgrounds.json`. `--all` sends every listed design; `--dry-run` shows what would be sent and sends nothing. The first time it meets a preview video, it makes lighter copies that look the same (`scripts/publish/videos.mjs`), among them the whole video one and a half times and twice as fast, for an opened design where the admin picks that speed, and the video as loops for the library's cards, made for three speeds (as filmed, one and a half times and twice as fast) at two sizes each, and for a video whose loop is heavy one more for phones (as much of the video from its start as fits in 16 MB), which takes ten to fifteen minutes; a recording that goes as it was filmed gets a note in its header so that browsers play it on after a wait (`scripts/publish/plays-on.mjs`); run `npm install` first, which brings ffmpeg.

It reads the site's address and your Publishing key from `.env.promptinspo` (git ignores it):

```
PROMPTINSPO_SITE=https://promptinspo.vercel.app
PROMPTINSPO_KEY=pik_…
```

Or tell your agent "publish <design>" (see `AGENTS.md`).

Source images and uncompressed meshes in `*/art/` are not in git.

## Prompt Inspo

The front page is now the Prompt Inspo platform: the library, a viewer for each
design (`/?d=<slug>`), pricing, sign-in, checkout, account, contact and submit.
Each design's metadata is in `catalog/designs.mjs`, its prompt in `catalog/prompts/`,
its preview video (optional) in `site/public/previews/<slug>.mp4`.
See [catalog/README.md](catalog/README.md) for adding content and for what still
needs a real backend.
