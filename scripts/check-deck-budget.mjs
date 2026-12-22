/**
 * Fail the build if the deck gets heavy again.
 *
 * The deck.pdf handed to LPs reached 35MB once (a 147MB source asset directory,
 * plus Chrome embedding every composited slide layer as a lossless 300 DPI
 * bitmap — see scripts/compress-pdf.mjs). Both halves of that are fixed in the
 * pipeline, and nothing about a deck edit would make a regression obvious, so
 * the budgets are asserted here instead of being remembered.
 *
 * A static project ships as it was made, so it gets one budget only: the total
 * size of its own files (DECK_STATIC_MAX_BYTES). Every project, either kind,
 * fails when a file its route serves (index.html, the PDF) does not exist.
 *
 * Four budgets, measured per built bundle project (scripts/project/outputs.mjs) in
 * .private/out/deck-gate/ after `npm run pdf`, each without the projects
 * nested inside it:
 *
 *   PDF            the artifact that gets emailed and put in the data room
 *   single asset   one image should never dominate a page load
 *   page load      everything /deck/ actually requests, which is the number a
 *                  viewer on hotel wifi feels
 *   deck images    every image shipped under .private/out/deck-gate/deck, referenced or not — the
 *                  backstop that catches "the optimize step silently no-oped"
 *
 * Every budget is env-overridable so a deliberate change is one variable and a
 * visible diff, not a code edit.
 *
 * Anything past DECK_BUDGET_WARN_PCT of its budget (default 90%) prints a
 * warning without failing. The PDF first breached its budget by 20KB, with no
 * signal on the run before — the deck is edited in place under .private/src/projects/ and
 * its weight drifts with every new asset, so the useful time to hear about that
 * is the cycle before it turns the build red.
 *
 * Usage: node scripts/check-deck-budget.mjs
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { OUT_ROOT } from "./project/build.mjs";
import { assetRefs, projectOutputs, walkOwn } from "./project/outputs.mjs";
import { resolvePath } from "./project/serve.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const DIST = join(REPO, OUT_ROOT, "deck-gate");
const MB = 1048576;

const budgets = {
  pdf: Number(process.env.DECK_PDF_MAX_BYTES || 4 * MB),
  asset: Number(process.env.DECK_ASSET_MAX_BYTES || 1.5 * MB),
  pageLoad: Number(process.env.DECK_PAGE_LOAD_MAX_BYTES || 8 * MB),
  images: Number(process.env.DECK_IMAGES_MAX_BYTES || 32 * MB),
  static: Number(process.env.DECK_STATIC_MAX_BYTES || 64 * MB),
};

const exists = (p) => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};

const IMAGE_RE = /\.(png|jpe?g|webp|gif)$/i;
const TEXT_RE = /\.(html|css|js|jsx|mjs|json)$/i;
const ASSET_EXTS = "png|jpe?g|webp|gif|svg";

// Every url() target in the deck's own CSS, quoted or not. assetRefs cannot
// stand in for this: it only matches paths with an `assets/` folder, its
// character class excludes spaces, and it lists no font extensions — so the
// deck's `url("./fonts/NB Akademie Std/NB Akademie Std.woff2")` was invisible
// to it. That reference pointed at /deck/fonts/, nothing was ever there, and
// the live deck plus every generated PDF silently rendered in fallback type.
const CSS_URL_RE = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;

const warnPct = Number(process.env.DECK_BUDGET_WARN_PCT || 90);

const failures = [];
const warnings = [];
const report = [];

function check(label, actual, budget, detail = "") {
  const pct = (actual / budget) * 100;
  const over = actual > budget;
  const near = !over && pct >= warnPct;
  const mark = over ? "✗" : near ? "⚠" : "✓";
  const line = `${mark} ${label}: ${(actual / MB).toFixed(2)}MB of ${(budget / MB).toFixed(2)}MB budget (${pct.toFixed(0)}%)${detail}`;
  report.push(line);
  if (over) failures.push(line);
  else if (near) warnings.push(line);
}

const projects = projectOutputs(REPO);
if (projects.length === 0) failures.push("✗ no built project to check");
for (const [i, project] of projects.entries()) {
  const label = `project ${i + 1}`;
  const DECK = project.dir;
  // 0. Every file the route serves exists.
  if (!exists(join(DECK, "index.html")))
    failures.push(`✗ ${label} has no index.html at ${relative(DIST, DECK)}/`);

  // 1. The PDF, the one file the gate serves for the manifest's PDF path.
  if (project.pdf) {
    if (!exists(project.pdf)) {
      failures.push(
        `✗ ${label} PDF missing at ${relative(DIST, project.pdf)}` +
          (project.ownPdf ? "" : " — did generate-pdf.mjs skip (no Chrome)?"),
      );
    } else {
      check(`${label} PDF`, statSync(project.pdf).size, budgets.pdf);
    }
  }

  if (project.build !== "bundle") {
    const own = walkOwn(DECK, /./, project.nested);
    check(
      `${label} total`,
      own.reduce((a, f) => a + statSync(f).size, 0),
      budgets.static,
      ` (${own.length} files)`,
    );
    continue;
  }

  // 2/4. Per-asset and total image weight.
  const images = walkOwn(DECK, IMAGE_RE, project.nested);
  const totalImages = images.reduce((a, f) => a + statSync(f).size, 0);
  const oversized = images
    .map((f) => ({ f, size: statSync(f).size }))
    .filter((i) => i.size > budgets.asset)
    .sort((a, b) => b.size - a.size);
  if (oversized.length > 0) {
    failures.push(
      `✗ ${oversized.length} asset(s) over the ${(budgets.asset / MB).toFixed(2)}MB per-file budget:`,
    );
    for (const { f, size } of oversized.slice(0, 10)) {
      failures.push(`    ${(size / MB).toFixed(2)}MB  ${relative(DECK, f)}`);
    }
  }
  check(
    `${label} images`,
    totalImages,
    budgets.images,
    ` (${images.length} files)`,
  );

  // 3. What loading /deck/ actually pulls down: the assets its own markup and
  // scripts name, plus the markup and scripts themselves.
  const textFiles = walkOwn(DECK, TEXT_RE, project.nested);
  const referenced = new Set();
  for (const f of textFiles) {
    for (const r of assetRefs(DECK, f, readFileSync(f, "utf8"), ASSET_EXTS)) {
      referenced.add(r.path);
    }
  }
  let pageLoad = textFiles.reduce((a, f) => a + statSync(f).size, 0);
  for (const path of referenced) {
    if (exists(path)) pageLoad += statSync(path).size;
    else
      failures.push(
        `✗ ${label} references a missing asset: ${relative(DECK, path)}`,
      );
  }

  // Every url() in the deck's CSS must resolve, fonts included. Site-absolute
  // targets resolve the way `npm run project -- serve` serves them, relative ones against the stylesheet's own
  // directory — the same way a browser resolves them.

  for (const css of textFiles.filter((f) => f.endsWith(".css"))) {
    for (const [, , target] of readFileSync(css, "utf8").matchAll(CSS_URL_RE)) {
      if (/^(?:data:|https?:|\/\/|#)/i.test(target)) continue;
      const clean = target.split(/[?#]/)[0];
      if (!clean) continue;
      const resolved = clean.startsWith("/")
        ? (resolvePath(REPO, clean) ?? join(DIST, clean))
        : join(dirname(css), clean);
      try {
        pageLoad += statSync(resolved).size;
      } catch {
        failures.push(
          `✗ ${relative(DIST, css)} references a missing file: ${clean}`,
        );
      }
    }
  }
  check(
    `${label} page load`,
    pageLoad,
    budgets.pageLoad,
    ` (${referenced.size} assets)`,
  );
}

for (const line of report) console.log(line);

if (failures.length === 0 && warnings.length > 0) {
  console.warn(
    `\ncheck-deck-budget: within budget, but ${warnings.length} at or past ${warnPct}% —` +
      ` shrink it now rather than after it turns the build red:`,
  );
  for (const line of warnings) console.warn(line);
}

if (failures.length > 0) {
  console.error("\ncheck-deck-budget: FAILED");
  for (const line of failures) console.error(line);
  console.error(
    "\nThe deck is over budget. Do not raise the budget to make this pass —\n" +
      "look at what grew: `npm run optimize-deck` output for asset weight, and\n" +
      "scripts/compress-pdf.mjs (needs ghostscript on PATH) for the PDF.",
  );
  process.exit(1);
}

console.log("check-deck-budget: all budgets OK");
