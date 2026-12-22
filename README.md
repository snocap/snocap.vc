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
| `generate-pdf.mjs`         | `pdf` (with `compress-pdf.mjs`)      | Serves the built deck the same way `npm run project -- serve` does and prints it to `deck.pdf` in headless Chrome using the deck's `@media print` styles.                                                                                                                                                     |
| `compress-pdf.mjs`         | `pdf` (after `generate-pdf.mjs`)     | Re-encodes the images Chrome embeds in `deck.pdf`. Chrome rasterises every composited slide layer losslessly at 300 DPI, which alone made this deck a 35MB PDF; ghostscript downsamples each image to the density it is displayed at (96 DPI = 1:1 on the 1920x1080 page) and JPEGs it, for ~3MB. Needs `gs`. |
| `check-deck-budget.mjs`    | `check:deck`                         | Size guard, run in CI after `npm run pdf`: fails the build if `deck.pdf`, any single asset, the deck page load, or the total deck image weight goes over budget. Every budget is env-overridable — see the header.                                                                                            |
| `verify-deck-assets.mjs`   | `verify-deck`                        | Integrity gate for deck images. Flags any image in `.private/src/projects` (or a dir passed as argv) that is exactly 262144 bytes (the retired DesignSync pull's silent-truncation boundary) or fails a full `sharp` decode, and exits non-zero. Runs in CI before the build.                                 |
| `vault/cli.mjs`            | `vault`, `vault:check`               | The content vault: unseal, seal, check, diff, rekey. See below.                                                                                                                                                                                                                                               |
| `project/cli.mjs`          | `project`                            | Builds, previews and versions private projects. See below.                                                                                                                                                                                                                                                    |

### The content vault

Private projects and some site data are committed encrypted under `vault/`
(`vault/projects/`, `vault/shared/`, `vault/site/`, the gates' code under
`vault/gates/`). File
names and project folder names under `vault/` are opaque ids, so neither a
name nor a diff says anything about the content.

Every vault command reads the key from `SITE_CONTENT_KEY` and prints counts and
key ids only, never the key or the plaintext. Set it for the one command that
needs it rather than exporting it into your shell, and never write it to a file
in the repo:

```
SITE_CONTENT_KEY="$(<command that prints the key>)" npm run vault -- unseal
```

In CI the key is a repository secret, set only on the steps that unseal or
build.

| Command                         | What it does                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------- |
| `npm run vault -- unseal`       | Decrypts `vault/` into `.private/src` (gitignored). Without a key it skips; `--strict` fails.   |
| `npm run vault -- seal`         | Encrypts `.private/src` back into `vault/`; formats it first, except `projects/` and `shared/`. |
| `npm run vault -- seal --check` | Fails when `.private/src` and `vault/` differ, i.e. an edit was not sealed.                     |
| `npm run vault:check`           | Keyless structural check of `vault/` (`--staged` checks the index instead).                     |
| `npm run vault -- diff [<ref>]` | Plaintext diff of `vault/` at `<ref>` against the working tree. Local terminal only.            |
| `npm run vault -- rekey`        | Re-encrypts everything with `SITE_CONTENT_KEY_NEXT`.                                            |
| `npm run vault -- clean`        | Deletes `.private`.                                                                             |

A leaked key means a rekey, and the old ciphertext stays in git history, so a
rekey alone does not undo a leak.

Rotating the key, in this order, so CI can unseal at every step:

1. Add the new key as the `SITE_CONTENT_KEY_NEXT` Actions secret.
2. Run `rekey` with both keys set and merge that PR. An interrupted rekey can
   be rerun; it reports success only after reopening the vault with the new key.
3. Replace `SITE_CONTENT_KEY` with the new key.
4. Delete `SITE_CONTENT_KEY_NEXT`.

### Private projects

A private project is a self-contained folder, `.private/src/projects/<name>/`
once unsealed, with its own `index.html`, scripts, styles and images, and a
`project.json`:

```
{ "path": "/x/", "worker": "<worker>", "build": "static" | "bundle",
  "pdf": "/x.pdf", "tracking": "<id>", "public": true }
```

`path` is where it is served, `worker` the Worker that fronts it (one whose
static assets are `.private/out/<worker>`); `pdf`, `tracking` and `public` are
optional. `static` copies the folder as is, minus `project.json`; `bundle`
makes the same copy minus its JSX sources, plus the bundle of the one
`<script type="module" src>` its `index.html` loads. Files keep their own
names. In a bundle, scripts refer to images by path string, not by `import`,
and stylesheets are linked from `index.html`, not imported. A project may use its own relative files, the site's `/assets/...`, npm
packages and other URLs, and files of the shared private folder
`.private/src/shared/` by relative path (`../../shared/<file>` from the
project's top; scripts refer from the top or their own file, HTML and CSS
from their own file). The build copies each shared file a project uses into
that project's output under an opaque name. A missing one fails the build, and
so does any other reference out of the project folder from HTML or CSS. A
`pdf` that names a file the project ships is served as is; otherwise the PDF
is printed from the project's page, which must then be a `deck-stage` page,
and the build fails when it is neither. Only the Workers in `PRIVATE_WORKERS` (`scripts/project/build.mjs`)
front a project that does not say `"public": true`. Adding one is: drop in the folder, write `project.json`, seal,
commit; the Worker's route table is generated from the manifests at build time.

Editing loop (the unseal, serve, seal and diff commands each need
`SITE_CONTENT_KEY` set, as above):

1. `npm ci`, then `npm run vault -- unseal`
2. Edit files in `.private/src/projects/<name>/`.
3. `npm run project -- serve <name>` builds it and serves `.private/out` with
   `public/assets` at `/assets` (`--port` to change it).
4. `npm run vault -- seal`, then `npm run vault -- seal --check`,
   `npm run vault:check` and `npm test`.
5. Review with `npm run vault -- diff` before committing (it compares against
   `HEAD`; GitHub shows only ciphertext), then commit `vault/`. For a committed
   branch, `npm run vault -- diff origin/main`. A ref from before projects were
   sealed folders uses the older vault layout and cannot be diffed against;
   compare the two unsealed trees instead. `.private` is never committed.

The deck pipeline, as CI runs it (`.github/workflows/project-build`, run by the
deploy and by the checks on every pull request):

```
npm run verify-deck                          # source images decode cleanly
npm run project -- build --worker deck-gate  # render into .private/out/deck-gate
npm run optimize-deck                        # cap at 1920px, pick a codec per image
npm run pdf                                  # print to PDF, then re-encode its images
npm run check:deck                           # fail if anything is over budget
```

Each project has a version: a hash of the committed files that shape it (its
own folder under `vault/projects`, `vault/shared`, `vault/site`, the project
and PDF scripts, fonts and the lockfile; `scripts/project/version.mjs` lists
them). The build writes it into the route table, and the gate sends it back as
the `X-Deck-Version` header on that project's paths.
`npm run project -- version <path>` prints the version of the project served at
`<path>`. The Pages
deploy runs `npm run project -- pages-guard dist`, which fails when a
project's path is in the Pages build.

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
