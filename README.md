# SNØCAP

<https://snocap.vc>

An Engineering-Led, Deeptech Venture Firm

## Scripts

Everything in `scripts/`. The `npm run` column lists the alias where one exists;
the rest are run directly.

| Script                     | `npm run`                            | What it does                                                                                                                                                                                                                                                                                                  |
| -------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `generate-charts.mjs`      | `generate:charts` (part of `build`)  | Renders each `src/data/seattle-investors/*.mmd` diagram to an inlined SVG via headless Chrome + mermaid, plus a branded OG share image. Skips gracefully if Chrome can't launch.                                                                                                                              |
| `generate-sectors.mjs`     | `generate:sectors` (part of `build`) | Pulls the "Sectors" multi-select options from the Airtable Applications table into `src/data/sectors.ts`, which powers the `/apply` form's `<datalist>`. No-ops (keeps the committed file) without `AIRTABLE_TOKEN`, `AIRTABLE_SECTORS_BASE` and `AIRTABLE_SECTORS_TABLE`.                                    |
| `optimize-deck-images.mjs` | `optimize-deck`                      | Post-build pass over `.private/out/deck-gate/deck/`: caps images at 1920px (the deck canvas) and picks a codec per image — JPEG for opaque photographs, WebP for photographs that need alpha, palette PNG for flat art — rewriting references when the extension changes. Never touches `.private/src`.       |
| `generate-pdf.mjs`         | `pdf` (with `compress-pdf.mjs`)      | Serves the built deck the same way `npm run deck -- serve` does and prints it to `deck.pdf` in headless Chrome using the deck's `@media print` styles.                                                                                                                                                        |
| `compress-pdf.mjs`         | `pdf` (after `generate-pdf.mjs`)     | Re-encodes the images Chrome embeds in `deck.pdf`. Chrome rasterises every composited slide layer losslessly at 300 DPI, which alone made this deck a 35MB PDF; ghostscript downsamples each image to the density it is displayed at (96 DPI = 1:1 on the 1920x1080 page) and JPEGs it, for ~3MB. Needs `gs`. |
| `check-deck-budget.mjs`    | `check:deck`                         | Size guard, run in CI after `npm run pdf`: fails the build if `deck.pdf`, any single asset, the deck page load, or the total deck image weight goes over budget. Every budget is env-overridable — see the header.                                                                                            |
| `verify-deck-assets.mjs`   | `verify-deck`                        | Integrity gate for deck images. Flags any image in `.private/src/decks` (or a dir passed as argv) that is exactly 262144 bytes (the retired DesignSync pull's silent-truncation boundary) or fails a full `sharp` decode, and exits non-zero. Runs in CI before the build.                                    |
| `vault/cli.mjs`            | `vault`, `vault:check`               | The content vault: unseal, seal, check, diff, rekey. See below.                                                                                                                                                                                                                                               |
| `deck/cli.mjs`             | `deck`                               | Builds, previews and versions a deck. See below.                                                                                                                                                                                                                                                              |

### The content vault

Deck content and some site data are committed encrypted under `vault/`
(`vault/decks/<deck>/`, `vault/site/`). The public templates live in the clear:
`decks/<deck>/` (slide templates, `deck.json`), `decks/engine/` and
`decks/shared/`. File names under `vault/` are opaque ids, so neither a name
nor a diff says anything about the content.

Every vault command reads the key from `SITE_CONTENT_KEY` and prints counts and
key ids only, never the key or the plaintext. Set it for the one command that
needs it rather than exporting it into your shell, and never write it to a file
in the repo:

```
SITE_CONTENT_KEY="$(<command that prints the key>)" npm run vault -- unseal
```

In CI the key is a repository secret, set only on the steps that unseal or
build.

| Command                         | What it does                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| `npm run vault -- unseal`       | Decrypts `vault/` into `.private/src` (gitignored). Without a key it skips; `--strict` fails. |
| `npm run vault -- seal`         | Formats `.private/src` with prettier and encrypts it back into `vault/`.                      |
| `npm run vault -- seal --check` | Fails when `.private/src` and `vault/` differ, i.e. an edit was not sealed.                   |
| `npm run vault:check`           | Keyless structural check of `vault/` (`--staged` checks the index instead).                   |
| `npm run vault -- diff [<ref>]` | Plaintext diff of `vault/` at `<ref>` against the working tree. Local terminal only.          |
| `npm run vault -- rekey`        | Re-encrypts everything with `SITE_CONTENT_KEY_NEXT`.                                          |
| `npm run vault -- clean`        | Deletes `.private`.                                                                           |

A leaked key means a rekey, and the old ciphertext stays in git history, so a
rekey alone does not undo a leak.

Rotating the key, in this order, so CI can unseal at every step:

1. Add the new key as the `SITE_CONTENT_KEY_NEXT` Actions secret.
2. Run `rekey` with both keys set and merge that PR. An interrupted rekey can
   be rerun; it reports success only after reopening the vault with the new key.
3. Replace `SITE_CONTENT_KEY` with the new key.
4. Delete `SITE_CONTENT_KEY_NEXT`.

### Editing the deck

1. Unseal: `npm run vault -- unseal`.
2. Edit. Strings, data and images are in `.private/src/decks/<deck>/`;
   layout is in `decks/<deck>/slides/`. Keep images full-res: everything that
   makes the deck small happens on the way to `.private/out`.
3. Preview: `npm run deck -- build fund`, then `npm run deck -- serve` and open
   the printed port (`--port` to change it). It serves `.private/out` with
   `public/assets` at `/assets`, the same layout the PDF step uses.
4. Seal and check: `npm run vault -- seal`, `npm run vault -- seal --check`,
   `npm run vault:check`, `npm test`.
5. Commit `vault/` and any template changes. `.private` is never committed.

The full pipeline, as CI runs it:

```
npm run verify-deck            # source images decode cleanly
npm run deck -- build fund     # render into .private/out/deck-gate
npm run optimize-deck          # cap at 1920px, pick a codec per image
npm run pdf                    # print to PDF, then re-encode its images
npm run check:deck             # fail if anything is over budget
```

`npm run deck -- version fund` prints the deck's version: a hash of the tracked
files that shape it (its templates, engine, shared code, vault files,
`vault/site`, fonts and the lockfile; `scripts/deck/version.mjs` lists them).
The deploy sends it back as the `X-Deck-Version` header.

### Live checks

The post-deploy checks are sealed in `vault/ops` (`.private/src/ops` once
unsealed). The deck and data room deploys run the ones for their own Worker;
the **Live Checks** workflow (manual dispatch) runs them all. Run them locally
with `node .private/src/ops/smoke.mjs [--set deploy|all] [--gate <name>]`. The
output is counts and check numbers only.

## TODO

- [ ] CI/CD
- [ ] Mobile Mode
- [ ] Write through to the translation files when translations are missing in dev mode...
- [ ] Add warnings when translations are missing
- [ ] Copy review for the founders section
- [ ] Better transitions for slideshow? automatically move between them?
- [ ] Captions for the ecosystem images? Slideshow in a slideshow?
- [ ] Intercept redirects for smooth scrolling
- [ ] Get why-we-invested blog posts live so we can link out
- [ ] Full Apply page
