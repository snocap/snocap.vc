// Builds private projects from their unsealed folders.
//
// A project is a self-contained folder, .private/src/projects/<name>/, with a
// project.json:
//
//   { "path": "/x/", "worker": "<worker dir>", "build": "static" | "bundle",
//     "pdf": "/x.pdf", "tracking": "<id>", "public": true }
//
// `path` is where it is served and `worker` the Worker that fronts it; pdf,
// tracking and public are optional. `static` copies the folder as is;
// `bundle` bundles the one <script type="module" src> entry of its index.html
// and copies the page's own scripts and stylesheets. Either way, images get
// keyed opaque names (assets/<id>.<ext>) and every reference to them is
// rewritten, a tracked project gets the PostHog key and its id, and the result
// goes to .private/out/<worker>/<path>/, the Worker's static assets. Every
// build also writes each Worker's route table. Messages are counts only,
// never a name, path or content.
import { build as esbuild } from "esbuild";
import { fileURLToPath } from "node:url";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, extname, join, posix } from "node:path";
import { fileId } from "../vault/envelope.mjs";
import { PRIVATE_DIR, SRC_DIR } from "../vault/layout.mjs";
import { keyringFromEnv } from "../vault/vault.mjs";
import { posthogSnippet } from "./page.mjs";

const TOOL_MODULES = fileURLToPath(
  new URL("../../node_modules", import.meta.url),
);
const TRACKER = fileURLToPath(new URL("./tracker.js", import.meta.url));

export const OUT_ROOT = `${PRIVATE_DIR}/out`;
export const ROUTES_DIR = `${OUT_ROOT}/routes`;
export const PROJECTS_DIR = `${SRC_DIR}/projects`;
export const MANIFEST = "project.json";

/** The Workers that may front a non-public project; any other needs `"public": true`. */
export const PRIVATE_WORKERS = new Set(["deck-gate", "dataroom-gate"]);

const IMAGE = /\.(png|jpe?g|webp|avif|gif|svg)$/i;
const TEXT = /\.(html?|css|m?js|json|txt|xml|webmanifest)$/i;
const PATH = /^\/(?:[a-z0-9][a-z0-9-]*\/)+$/;
const PDF = /^\/[a-z0-9][a-z0-9/-]*\.pdf$/;
const TRACKING = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const NAME = /^[a-z0-9][a-z0-9-]*$/;
const KEYS = new Set(["path", "worker", "build", "pdf", "tracking", "public"]);

export class BuildError extends Error {}

function readJson(path, what) {
  if (!existsSync(path)) throw new BuildError(`missing ${what}`);
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new BuildError(`${what} is not valid JSON`);
  }
}

function walkFiles(dir, rel = "", out = []) {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walkFiles(dir, p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

/** Projects with a folder under .private/src/projects. */
export function listProjects(repo) {
  const root = join(repo, PROJECTS_DIR);
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && NAME.test(e.name))
    .map((e) => e.name)
    .sort();
}

/** The path prefixes a Worker's wrangler.toml routes it, and whether it serves .private/out/<worker>. */
export function workerConfig(repo, worker) {
  const file = join(repo, SRC_DIR, "workers", worker, "wrangler.toml");
  if (!NAME.test(worker) || !existsSync(file))
    throw new BuildError("a project names a Worker that does not exist");
  const toml = readFileSync(file, "utf8");
  const prefixes = [...toml.matchAll(/pattern\s*=\s*"[^"/]*(\/[^"]*)"/g)].map(
    (m) => m[1].replace(/\*$/, ""),
  );
  const assets = /^\[assets\][^[]*?^directory\s*=\s*"([^"]*)"/ms.exec(
    toml,
  )?.[1];
  return { prefixes, servesProjects: assets === `../../../out/${worker}` };
}

/** Reads and checks a project's manifest, including that its Worker can serve it. */
export function readManifest(repo, name) {
  if (!NAME.test(name))
    throw new BuildError("project names are lowercase words");
  const m = readJson(join(repo, PROJECTS_DIR, name, MANIFEST), MANIFEST);
  if (
    !m ||
    typeof m !== "object" ||
    Object.keys(m).some((k) => !KEYS.has(k)) ||
    !PATH.test(m.path ?? "") ||
    typeof m.worker !== "string" ||
    !["static", "bundle"].includes(m.build) ||
    (m.pdf !== undefined && !PDF.test(m.pdf)) ||
    (m.tracking !== undefined && !TRACKING.test(String(m.tracking))) ||
    (m.public !== undefined && typeof m.public !== "boolean")
  ) {
    throw new BuildError(
      `${MANIFEST} needs path, worker and build (static or bundle); pdf, tracking and public are optional`,
    );
  }
  const worker = workerConfig(repo, m.worker);
  if (!worker.servesProjects)
    throw new BuildError(
      "a project names a Worker that serves no project files",
    );
  const routed = (p) => worker.prefixes.some((prefix) => p.startsWith(prefix));
  if (!routed(m.path) || (m.pdf && !routed(m.pdf)))
    throw new BuildError("a project path is not routed to its Worker");
  if (!PRIVATE_WORKERS.has(m.worker) && m.public !== true) {
    throw new BuildError(
      'a project on any other Worker must say "public": true',
    );
  }
  return m;
}

/** The output folder of a project, relative to its Worker's static assets. */
export const outputOf = (m) => m.path.slice(1, -1);

/** Every path a Worker serves for one project by exact match. */
export function claimedPaths(m) {
  const output = outputOf(m);
  const paths = [`/${output}`, `/${output}/`];
  if (m.pdf) paths.push(m.pdf, `/${output}/${output.split("/").pop()}.pdf`);
  return paths;
}

/**
 * Each Worker's route table, { worker: [{ output, pdf? }] }, sorted. Fails when
 * two projects claim one path.
 */
export function routeTables(repo) {
  const owner = new Set();
  const tables = {};
  for (const name of listProjects(repo)) {
    const m = readManifest(repo, name);
    for (const p of new Set(claimedPaths(m))) {
      if (owner.has(p)) throw new BuildError("two projects claim one path");
      owner.add(p);
    }
    (tables[m.worker] ??= []).push(
      m.pdf ? { output: outputOf(m), pdf: m.pdf } : { output: outputOf(m) },
    );
  }
  for (const t of Object.values(tables))
    t.sort((a, b) => a.output.localeCompare(b.output));
  return tables;
}

/** Writes .private/out/routes/<worker>.json for every Worker that fronts a project. */
export function writeRoutes(repo) {
  const tables = routeTables(repo);
  const dir = join(repo, ROUTES_DIR);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const [worker, table] of Object.entries(tables)) {
    writeFileSync(
      join(dir, `${worker}.json`),
      JSON.stringify(table, null, 2) + "\n",
    );
  }
  return Object.values(tables).reduce((n, t) => n + t.length, 0);
}

/** A relative reference inside the project folder, or null for anything else. */
function localRef(ref) {
  if (/^[a-z][a-z0-9+.-]*:|^\/\/|^\//i.test(ref)) return null;
  const clean = posix.normalize(ref.replace(/^\.\//, ""));
  if (clean.startsWith("..") || clean.includes("\\"))
    throw new BuildError("index.html refers outside its project folder");
  return clean;
}

const TAG = /<(script|link)\b[^>]*>(?:\s*<\/script>)?/gi;
const attr = (tag, name) =>
  new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, "i").exec(tag)?.[1];

/** A bundle page's entry module and the local scripts and stylesheets it loads. */
export function pageParts(html) {
  const entries = [];
  const files = [];
  for (const m of html.matchAll(TAG)) {
    const tag = m[0];
    const isScript = m[1].toLowerCase() === "script";
    const ref = isScript ? attr(tag, "src") : attr(tag, "href");
    if (!ref) continue;
    if (!isScript && (attr(tag, "rel") ?? "").toLowerCase() !== "stylesheet")
      continue;
    const local = localRef(ref);
    if (!local) continue;
    if (isScript && (attr(tag, "type") ?? "").toLowerCase() === "module")
      entries.push({ tag, path: local });
    else files.push(local);
  }
  if (entries.length !== 1)
    throw new BuildError(
      'a bundle project needs exactly one <script type="module" src> in index.html',
    );
  return { entry: entries[0], files: [...new Set(files)] };
}

/** Maps every image in a project to its output name, assets/<keyed id>.<ext>. */
export function imageNames(files, name, derived) {
  const names = new Map();
  for (const rel of files) {
    if (IMAGE.test(rel))
      names.set(
        rel,
        `assets/${fileId(derived, `projects/${name}/${rel}`)}${extname(rel).toLowerCase()}`,
      );
  }
  return names;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Replaces each reference to a project image (its path relative to the
 * project folder, optionally with "./") with its output name, and records the
 * images referenced in `used`.
 */
export function rewriteImages(text, names, used) {
  if (names.size === 0) return text;
  const paths = [...names.keys()].sort((a, b) => b.length - a.length);
  const re = new RegExp(
    `(?<![\\w./-])(?:\\./)?(${paths.map(escapeRe).join("|")})(?![\\w./-])`,
    "g",
  );
  return text.replace(re, (_, p) => {
    used.add(p);
    return names.get(p);
  });
}

const escapeAttr = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

/** Sets attributes on the <html> tag, replacing any it already has. */
function setHtmlAttrs(html, attrs) {
  return html.replace(/<html\b([^>]*)>/i, (_, rest) => {
    let a = rest;
    for (const [k, v] of Object.entries(attrs)) {
      a = a.replace(new RegExp(`\\s${k}\\s*=\\s*"[^"]*"`, "i"), "");
      a += ` ${k}="${escapeAttr(v)}"`;
    }
    return `<html${a}>`;
  });
}

/**
 * The output index.html: the pdf and tracking id as <html> attributes, the
 * bundle in place of the entry, and for a tracked project the PostHog loader
 * in the head and the tracker before the bundle.
 */
export function renderPage(html, { entryTag, pdf, tracking, posthogKey }) {
  let page = setHtmlAttrs(html, {
    ...(pdf ? { "data-pdf": pdf } : {}),
    ...(tracking ? { "data-deck-id": tracking } : {}),
  });
  if (entryTag) {
    const tracker = tracking
      ? '<script src="deck-tracker.js"></script>\n    '
      : "";
    page = page.replace(
      entryTag,
      () => `${tracker}<script src="deck.js"></script>`,
    );
  } else if (tracking) {
    page = page.replace(
      /<\/body>/i,
      () => '  <script src="deck-tracker.js"></script>\n  </body>',
    );
  }
  if (tracking) {
    if (!/<\/head>/i.test(page))
      throw new BuildError("a tracked project's index.html needs a head");
    page = page.replace(
      /<\/head>/i,
      () => `${posthogSnippet(posthogKey)}\n  </head>`,
    );
  }
  return page;
}

/** Empties `dir` except the output folders of other projects nested in it. */
function cleanOutput(dir, keep) {
  if (!existsSync(dir)) return;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (keep.has(p)) continue;
    if (e.isDirectory() && [...keep].some((k) => k.startsWith(p + "/"))) {
      cleanOutput(p, keep);
      continue;
    }
    rmSync(p, { recursive: true, force: true });
  }
}

async function bundle(entry) {
  const result = await esbuild({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    sourcemap: false,
    legalComments: "none",
    format: "iife",
    nodePaths: [TOOL_MODULES],
    target: "es2020",
    jsx: "automatic",
    loader: { ".jsx": "jsx", ".mjs": "js" },
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
    logLevel: "silent",
  }).catch((e) => {
    throw new BuildError(
      `bundle failed with ${e.errors?.length ?? 1} error(s)`,
    );
  });
  return Buffer.from(result.outputFiles[0].contents).toString("utf8");
}

/** Builds project `name` into .private/out/<worker>/<path>/. */
export async function buildProject(repo, name, { env = process.env } = {}) {
  const ring = keyringFromEnv(env);
  const m = readManifest(repo, name);
  const src = join(repo, PROJECTS_DIR, name);
  const all = walkFiles(src).filter((f) => f !== MANIFEST);
  if (!all.includes("index.html"))
    throw new BuildError("a project needs an index.html");
  let posthogKey;
  if (m.tracking) {
    posthogKey = readJson(
      join(repo, SRC_DIR, "site", "posthog.json"),
      "site settings",
    ).key;
    if (typeof posthogKey !== "string" || !posthogKey)
      throw new BuildError("site settings have no analytics key");
  }
  const names = imageNames(all, name, ring.primary);
  const used = new Set();
  const outputs = new Map(); // rel -> text, for files written after image rewriting
  const html = readFileSync(join(src, "index.html"), "utf8");
  let entryTag;
  let copies;
  if (m.build === "bundle") {
    const { entry, files } = pageParts(html);
    entryTag = entry.tag;
    outputs.set("deck.js", await bundle(join(src, entry.path)));
    copies = files;
    for (const rel of files)
      if (!all.includes(rel))
        throw new BuildError(
          "index.html loads a file its project does not have",
        );
  } else {
    copies = all.filter((f) => f !== "index.html" && !IMAGE.test(f));
  }
  for (const rel of copies) {
    if (TEXT.test(rel)) outputs.set(rel, readFileSync(join(src, rel), "utf8"));
  }
  outputs.set(
    "index.html",
    renderPage(html, {
      entryTag,
      pdf: m.pdf,
      tracking: m.tracking,
      posthogKey,
    }),
  );

  const out = join(repo, OUT_ROOT, m.worker, outputOf(m));
  const nested = new Set(
    listProjects(repo)
      .filter((p) => p !== name)
      .map((p) => readManifest(repo, p))
      .filter((o) => o.worker === m.worker)
      .map((o) => join(repo, OUT_ROOT, o.worker, outputOf(o)))
      .filter((p) => p.startsWith(out + "/")),
  );
  cleanOutput(out, nested);
  const put = (rel, write) => {
    mkdirSync(dirname(join(out, rel)), { recursive: true });
    write(join(out, rel));
  };
  for (const [rel, text] of outputs) {
    const rewritten = rewriteImages(text, names, used);
    put(rel, (p) => writeFileSync(p, rewritten));
  }
  for (const rel of copies)
    if (!TEXT.test(rel)) put(rel, (p) => copyFileSync(join(src, rel), p));
  if (m.tracking) copyFileSync(TRACKER, join(out, "deck-tracker.js"));
  // A static project keeps every image; a bundle only the ones it references.
  const images = m.build === "static" ? [...names.keys()] : [...used];
  for (const rel of images)
    put(names.get(rel), (p) => copyFileSync(join(src, rel), p));
  return { images: images.length, worker: m.worker };
}

/** Builds every project, or every project fronted by `worker`, and the route tables. */
export async function buildAll(repo, { worker, env = process.env } = {}) {
  writeRoutes(repo);
  let projects = 0;
  let images = 0;
  for (const name of listProjects(repo)) {
    if (worker && readManifest(repo, name).worker !== worker) continue;
    const r = await buildProject(repo, name, { env });
    projects++;
    images += r.images;
  }
  return { projects, images };
}
