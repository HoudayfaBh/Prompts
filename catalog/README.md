# Promptinspo platform

The library, design viewer, pricing, sign-in, checkout, account, contact and
submit pages. Vanilla TypeScript and CSS, built by the same Vite config as
the designs. `npm run dev`, then http://localhost:4100.

| Where | What |
| --- | --- |
| `catalog/designs.mjs` | Type, industry, styles, Free/Pro, featured order and date of every design. The spotlight list. |
| `catalog/prompts/<slug>.md` | The prompt for each design. |
| `catalog/backgrounds.json` | The Backgrounds page: scenes of the designs that work alone behind a hero, all 16:9, without lettering or buttons. `scripts/backgrounds/list.mjs` names them; `node scripts/backgrounds/shoot.mjs` photographs the running heroes (dev server on), `node scripts/backgrounds/film.mjs` films the scenes that move as loops without a seam (4K, and a light copy for the page's wall), and `python3 scripts/backgrounds.py` writes pictures and films to `site/public/plates/` and this list. |
| `catalog/colors.json` | The library's colour filter: the palette and each design's colours, measured from its cover. Written by `python3 scripts/colors.py`; run it again after adding a design or changing a cover. |
| `catalog/plugin.mjs` | Vite plugin: the `virtual:catalog` data, header/footer partials, the stand-in API routes, the source zips. |
| `site/index.html` | The library (`?d=<slug>` opens a design). |
| `site/{pricing,signin,signup,checkout,account,contact,submit}/` | The other pages. |
| `site/platform/` | Shared code and styles. `base.css` holds the design tokens. |
| `site/platform/wall.ts` | The second top band (`/?hero=2`, and the fallback without WebGL): every cover on one drifting plane, lit by the cursor. |
| `site/platform/promptfield.ts` | The main top band: the library's prompts set as type, lit by the moving corner light, a lens under the cursor. |
| `site/platform/glow.ts` | The moving corner light (after the folio's): a WebGL sweep in the logo colours on any `[data-glow]` panel (`bl`, `br`, `tr`; `data-glow-m` for phones). |
| `site/platform/plans.ts` | Plan names, prices and features. |
| `site/platform/api.ts`, `session.ts` | Everything that will talk to a server (see below). |
| `site/public/brand/` | The mark: `favicon.svg`, `logo-glass.png` (transparent). |

## Adding or changing content

**A new design.** Add it as before (its folder, `heroes.mjs`, `npm run covers -- <slug>`).
It appears in the library straight away as a Pro landing page. Then give it an
entry in `designs.mjs` and a prompt in `prompts/<slug>.md`.

**Preview videos.** Drop a file named after the design into `site/public/previews/`:

```
site/public/previews/pigment.mp4    required
site/public/previews/pigment.webm   optional, used first where supported
site/public/previews/pigment.webp   optional poster; otherwise the cover is used
```

Reload and it is used everywhere. Cards play it on hover (on phones, the card
nearest the middle of the screen plays). The viewer and the spotlight play it
on a loop. To replace one, overwrite the file. Recommended: 16:10 (1600×1000 or
1440×900), 6–12 s, a seamless loop, no sound, H.264, around 2–4 MB.

**Prices** are in `site/platform/plans.ts`. **Free designs** are `access: 'free'`
in `designs.mjs`.

**Reviewing every state.** Add `?as=visitor`, `?as=free`, `?as=pro` or
`?as=team` to any page URL to switch the stand-in account.

## For the developer: what is a stand-in

Nothing here talks to a server yet. All of it goes through `site/platform/api.ts`
and `site/platform/session.ts`; the pages use nothing else, so the swap happens there.

- **Accounts.** `signIn`, `signUp`, `signInWith('google' | 'github')`,
  `requestPasswordReset`, `updateProfile`, `changePassword`, `deleteAccount`
  keep a fake session in localStorage. Replace them with your auth provider.
  `session()` and the `pi:session` event are what the UI reads.
- **Subscriptions.** `subscribe`, `cancelSubscription`, `resumeSubscription`
  and `updateCard` always succeed. The checkout's card fields are a designed
  stand-in for the payment provider's own embedded fields; Apple Pay and Google
  Pay buttons are placeholders for its express checkout. Invoices on the account
  page are generated from the subscription date; their PDF links need real URLs.
- **Gating.** `canUse(design)` in `session.ts` decides access: free designs
  need an account, the rest need Pro or Team. The server must enforce the same rule.
- **Prompts and code are public in this build.** `npm run build` writes
  `dist/api/prompts/<slug>.txt` and `dist/api/source/<slug>.zip` (each design
  as a standalone Vite project, made by `sourceZip()` in `plugin.mjs`). In
  production, serve them from an authenticated endpoint (`getPrompt`,
  `getSourceUrl`, ideally a signed short-lived URL) and drop them from `dist/`.
  `SOURCES=0 npm run build` skips the zips.
- **Saved designs and activity** live in localStorage; move them to the account.
- **Forms.** `sendContact` and `submitDesign` (name, email, design name, type, live link)
  need endpoints. Team invitations on the account page are local only.
- **Still to write:** Terms, Privacy and refund pages (sign-up and the FAQ refer
  to them), and the real contact address (`hello@promptinspo.com` is a placeholder
  in `site/contact/index.html`).
