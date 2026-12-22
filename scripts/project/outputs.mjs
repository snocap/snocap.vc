// The built projects of one Worker, from its route table: where each project's
// output is, which other projects' output sits inside it, and where its PDF
// goes. The deck pipeline scripts (images, PDF, budgets) run once per entry,
// so a project nested in another's path is never judged as part of it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { OUT_ROOT, ROUTES_DIR } from "./build.mjs";
import { pdfAsset } from "./resolve.mjs";

/**
 * [{ dir, url, build, pdf?, ownPdf, nested }] for every project `worker`
 * fronts: `pdf` is the one file the gate serves for the manifest's PDF path,
 * `ownPdf` that the project ships that file itself (so nothing generates it),
 * `nested` the output dirs of projects inside `dir`.
 */
export function projectOutputs(repo, worker = "deck-gate") {
  const file = join(repo, ROUTES_DIR, `${worker}.json`);
  if (!existsSync(file)) return [];
  const table = JSON.parse(readFileSync(file, "utf8"));
  const root = join(repo, OUT_ROOT, worker);
  const dirOf = (output) => join(root, output);
  return table.map((entry) => {
    const { output, build, pdf, ownPdf } = entry;
    return {
      dir: dirOf(output),
      url: `/${output}/`,
      build,
      pdf: pdf ? join(root, pdfAsset(entry)) : undefined,
      ownPdf: ownPdf === true,
      nested: table
        .filter((o) => o.output.startsWith(`${output}/`))
        .map((o) => dirOf(o.output)),
    };
  });
}

const FROM_FILE = /\.(?:html?|css|svg)$/i;

/**
 * The asset references in text file `file` of the project output at `dir`:
 * each whole relative reference with an `assets/` folder and an extension in
 * `exts`, as { ref, index, path }. `path` is resolved from the file for HTML,
 * CSS and SVG, and from the project's top, where its page is, for scripts.
 * Site-absolute references (`/assets/...`) and other URLs are not the
 * project's files and are left out.
 */
export function assetRefs(dir, file, body, exts) {
  const re = new RegExp(
    `(?<![\\w./-])(?:\\.{1,2}/)*(?:[\\w-][\\w.-]*/)*assets/[\\w./-]+\\.(?:${exts})(?![\\w-])`,
    "gi",
  );
  const base = FROM_FILE.test(file) ? dirname(file) : dir;
  return [...body.matchAll(re)].map((m) => ({
    ref: m[0],
    index: m.index,
    path: join(base, m[0]),
  }));
}

/** Files under `dir` whose name matches `test`, leaving out the `skip` dirs. */
export function walkOwn(dir, test, skip = []) {
  const files = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (!skip.includes(full)) files.push(...walkOwn(full, test, skip));
    } else if (test.test(e.name)) files.push(full);
  }
  return files;
}
