// Builds private projects from their unsealed folders.
//
// A project is a self-contained folder, .private/src/projects/<name>/, with a
// project.json:
//
//   { "path": "/x/", "worker": "<worker dir>", "build": "static" | "bundle",
//     "pdf": "/x.pdf", "tracking": "<id>", "public": true }
//
// `path` is where it is served and `worker` the Worker that fronts it; pdf,
// tracking and public are optional. `static` copies the folder verbatim,
// minus project.json; `bundle` makes the same copy minus its JSX sources,
// plus the bundle of the one <script type="module" src> entry of its
// index.html. Files keep their own names and folders, a tracked project gets
// the PostHog key and its id, and the result goes to
// .private/out/<worker>/<path>/, the Worker's static assets. Every
// build also writes each Worker's route table. Messages are counts only,
// never a name, path or content.
//
// A project may also use files of the shared private folder,
// .private/src/shared/, by relative path (../../shared/<file> from the
// project's top), so the unsealed folder works when opened as is. HTML and
// CSS refer relative to their own file, scripts relative to the project's
// top, where their page is, or to their own file. The build copies each
// shared file a project uses into that project's output under an opaque name
// and points the reference there. Any other reference out of the project
// folder in HTML or CSS fails the build; other strings in scripts are left
// alone.
import { build as esbuild } from "esbuild";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, posix } from "node:path";
import { PRIVATE_DIR, projectId, SRC_DIR } from "../vault/layout.mjs";
import { keyringFromEnv } from "../vault/vault.mjs";
import { posthogSnippet } from "./page.mjs";
import { pdfAsset } from "./resolve.mjs";
import { projectVersion, trackedProjects } from "./version.mjs";

const TOOL_MODULES = fileURLToPath(
  new URL("../../node_modules", import.meta.url),
);
const TRACKER = fileURLToPath(new URL("./tracker.js", import.meta.url));

export const OUT_ROOT = `${PRIVATE_DIR}/out`;
export const ROUTES_DIR = `${OUT_ROOT}/routes`;
export const PROJECTS_DIR = `${SRC_DIR}/projects`;
export const SHARED_DIR = `${SRC_DIR}/shared`;
export const MANIFEST = "project.json";

/** The Workers that may front a non-public project; any other needs `"public": true`. */
export const PRIVATE_WORKERS = new Set(["deck-gate", "dataroom-gate"]);

const JSX = /\.[jt]sx$/i;
const PATH = /^\/(?:[a-z0-9][a-z0-9-]*\/)+$/;
const PDF = /^\/(?:[a-z0-9][a-z0-9-]*\/)*[a-z0-9][a-z0-9-]*\.pdf$/;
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
  const names = readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  const bad = names.filter((n) => !NAME.test(n)).length;
  if (bad)
    throw new BuildError(
      `${bad} project folder(s) are not named in lowercase words`,
    );
  return names;
}

/**
 * The path prefixes a Worker's wrangler.toml routes it, whether it serves
 * .private/out/<worker>, and the paths it keeps for itself, listed in an
 * optional reserved.json beside its wrangler.toml.
 */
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
  const reservedFile = join(dirname(file), "reserved.json");
  const reserved = existsSync(reservedFile)
    ? readJson(reservedFile, "a Worker's reserved paths")
    : [];
  if (!Array.isArray(reserved) || reserved.some((p) => typeof p !== "string"))
    throw new BuildError("a Worker's reserved paths are not a list of paths");
  return {
    prefixes,
    servesProjects: assets === `../../../out/${worker}`,
    reserved,
  };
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
  const isReserved = (p) =>
    worker.reserved.some(
      (r) => p === r || p.startsWith(`${r}/`) || p === `${r}.pdf`,
    );
  if (isReserved(m.path) || (m.pdf && isReserved(m.pdf)))
    throw new BuildError("a project path is reserved by its Worker");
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
export function claimedPaths(m, ownPdf = false) {
  const output = outputOf(m);
  const paths = [`/${output}`, `/${output}/`];
  if (m.pdf) paths.push(m.pdf, pdfAsset({ output, pdf: m.pdf, ownPdf }));
  return paths;
}

/**
 * Whether project `name` ships the file its manifest `pdf` names, served as
 * is. Otherwise the PDF is printed from its deck-stage page, so a project
 * with neither fails the build.
 */
function shipsPdf(repo, name, m) {
  const top = `/${outputOf(m)}/`;
  const src = join(repo, PROJECTS_DIR, name);
  if (m.pdf.startsWith(top) && existsSync(join(src, m.pdf.slice(top.length))))
    return true;
  const stage = walkFiles(src).some(
    (f) =>
      TEXT.test(f) && readFileSync(join(src, f), "utf8").includes("deck-stage"),
  );
  if (!stage)
    throw new BuildError(
      "a project's pdf must name a PDF file in its folder, or the project must be a deck-stage page to print it from",
    );
  return false;
}

/**
 * Looks up each project's version at HEAD (./version.mjs) by finding its
 * vault folder with the key in `env`. A project gets none when no key is set
 * or its folder is not committed yet, as in a local build; the deploy checks
 * that the version it serves is there.
 * @returns {(name: string) => string | undefined}
 */
export function committedVersions(repo, env = process.env) {
  const ring = keyringFromEnv(env, { strict: false });
  if (!ring) return () => undefined;
  const tracked = trackedProjects(repo);
  return (name) => {
    const id = [ring.primary, ring.next]
      .filter(Boolean)
      .map((k) => projectId(k, name))
      .find((i) => tracked.includes(i));
    return id ? projectVersion(repo, id) : undefined;
  };
}

/**
 * Each Worker's route table,
 * { worker: [{ output, build, folders, version?, pdf?, ownPdf? }] }, sorted.
 * `folders` lists the subfolders holding an index.html, served at their
 * folder URL. `version` is the project's version, from `versions`.
 * `ownPdf` means the project ships the file its `pdf` names, served as is,
 * so none is generated. Fails when two projects claim one path.
 */
export function routeTables(repo, versions = () => undefined) {
  const owner = new Set();
  const tables = {};
  for (const name of listProjects(repo)) {
    const m = readManifest(repo, name);
    const ownPdf = m.pdf !== undefined && shipsPdf(repo, name, m);
    for (const p of new Set(claimedPaths(m, ownPdf))) {
      if (owner.has(p)) throw new BuildError("two projects claim one path");
      owner.add(p);
    }
    const output = outputOf(m);
    const folders = walkFiles(join(repo, PROJECTS_DIR, name))
      .filter((f) => f.endsWith("/index.html"))
      .map((f) => f.slice(0, -"/index.html".length))
      .sort();
    const entry = { output, build: m.build, folders };
    const version = versions(name);
    if (version) entry.version = version;
    if (m.pdf) entry.pdf = m.pdf;
    if (ownPdf) entry.ownPdf = true;
    (tables[m.worker] ??= []).push(entry);
  }
  for (const t of Object.values(tables))
    t.sort((a, b) => a.output.localeCompare(b.output));
  return tables;
}

/** Writes .private/out/routes/<worker>.json for every Worker that fronts a project. */
export function writeRoutes(repo, versions) {
  const tables = routeTables(repo, versions);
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

/**
 * A relative reference inside the project folder, or null for anything else;
 * a reference out of the folder is checked by sharedRefs.
 */
function localRef(ref) {
  if (/^[a-z][a-z0-9+.-]*:|^\/\/|^\//i.test(ref)) return null;
  if (ref.includes("\\"))
    throw new BuildError("index.html refers outside its project folder");
  const clean = posix.normalize(ref.replace(/^\.\//, ""));
  return clean.startsWith("..") ? null : clean;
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

const TEXT = /\.(?:html?|css|[cm]?js|[jt]sx?)$/i;
const SCRIPT = /\.(?:[cm]?js|[jt]sx?)$/i;
const SCRIPT_BODY = /(<script\b[^>]*>)([\s\S]*?)<\/script>/gi;
const MARKUP_REF = /(?<=[\s"'`(=,])(?:\.\/)?(?:\.\.\/)+[^"'`()\s?#,<>]*/g;
const STRING_REF = /(?<=["'`(]\s*)(?:\.\/)?(?:\.\.\/)+[^"'`()\s?#]*/g;

/**
 * Replaces each `../` reference in file `rel` with fn(ref, inScript): every
 * one in HTML attributes and CSS, quoted ones in scripts and inline scripts.
 */
function mapRefs(rel, text, fn) {
  const strings = (t) => t.replace(STRING_REF, (r) => fn(r, true));
  const markup = (t) => t.replace(MARKUP_REF, (r) => fn(r, false));
  if (SCRIPT.test(rel)) return strings(text);
  if (!/\.html?$/i.test(rel)) return markup(text);
  let out = "";
  let last = 0;
  for (const m of text.matchAll(SCRIPT_BODY)) {
    const body = m.index + m[1].length;
    out += markup(text.slice(last, body)) + strings(m[2]);
    last = body + m[2].length;
  }
  return out + markup(text.slice(last));
}

/**
 * The shared files project `name`'s file `rel` refers to: a map from each
 * reference to { file, from }, `file` relative to .private/src/shared and
 * `from` the folder, relative to the project's top, the reference is
 * resolved from. Fails on a reference to a shared file that does not exist,
 * and on one in HTML or CSS to anything else outside the project folder.
 */
export function sharedRefs(repo, name, rel, text) {
  const top = `projects/${name}`;
  const own = posix.dirname(`${top}/${rel}`);
  const bases = SCRIPT.test(rel) ? [top, own] : [own];
  const refs = new Map();
  mapRefs(rel, text, (ref, inScript) => {
    for (const base of bases) {
      const target = posix.normalize(posix.join(base, ref));
      if (!target.startsWith("shared/") || target.endsWith("/")) continue;
      const file = join(repo, SRC_DIR, target);
      if (!existsSync(file) || !statSync(file).isFile())
        throw new BuildError(
          "a project refers to a shared file that does not exist",
        );
      const from = posix.relative(top, base) || ".";
      refs.set(ref, { file: target.slice("shared/".length), from });
      return ref;
    }
    const target = posix.normalize(posix.join(own, ref));
    if (!inScript && target !== top && !target.startsWith(`${top}/`))
      throw new BuildError("a project refers to a file outside its folder");
    return ref;
  });
  return refs;
}

/** The opaque output name of a shared file: a hash of its content, with its extension. */
function sharedName(repo, file) {
  const bytes = readFileSync(join(repo, SHARED_DIR, file));
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  return `${hash}${posix.extname(file).toLowerCase()}`;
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
export async function buildProject(repo, name) {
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
  const used = new Set();
  /** File `rel`'s text with its shared references pointed at their output copies. */
  const withShared = (rel, text) => {
    const refs = sharedRefs(repo, name, rel, text);
    for (const { file } of refs.values()) used.add(file);
    return mapRefs(rel, text, (ref) => {
      const r = refs.get(ref);
      return r ? posix.relative(r.from, sharedName(repo, r.file)) : ref;
    });
  };
  const html = withShared(
    "index.html",
    readFileSync(join(src, "index.html"), "utf8"),
  );
  let entryTag;
  let bundled;
  let copies = all.filter((f) => f !== "index.html");
  if (m.build === "bundle") {
    const { entry, files } = pageParts(html);
    entryTag = entry.tag;
    for (const rel of files)
      if (!all.includes(rel))
        throw new BuildError(
          "index.html loads a file its project does not have",
        );
    const sources = copies.filter((f) => f === entry.path || JSX.test(f));
    copies = copies.filter((f) => !sources.includes(f));
    bundled = await bundle(join(src, entry.path));
    const refs = new Map();
    for (const rel of sources)
      for (const [ref, { file }] of sharedRefs(
        repo,
        name,
        rel,
        readFileSync(join(src, rel), "utf8"),
      )) {
        used.add(file);
        refs.set(ref, sharedName(repo, file));
      }
    bundled = mapRefs("deck.js", bundled, (ref) => refs.get(ref) ?? ref);
  }

  const out = join(repo, OUT_ROOT, m.worker, outputOf(m));
  const nested = new Set(
    listProjects(repo)
      .filter((p) => p !== name)
      .map((p) => readManifest(repo, p))
      .filter((o) => o.worker === m.worker)
      .map((o) => join(repo, OUT_ROOT, o.worker, outputOf(o)))
      .filter((p) => p.startsWith(out + "/")),
  );
  const writes = [
    ...copies,
    ...[...used].map((f) => sharedName(repo, f)),
    ...(bundled !== undefined ? ["deck.js"] : []),
    ...(m.tracking ? ["deck-tracker.js"] : []),
    "index.html",
  ];
  if (
    writes.some((rel) =>
      [...nested].some((n) => join(out, rel).startsWith(n + "/")),
    )
  )
    throw new BuildError("two projects claim one path");
  cleanOutput(out, nested);
  const put = (rel, write) => {
    mkdirSync(dirname(join(out, rel)), { recursive: true });
    write(join(out, rel));
  };
  for (const rel of copies) {
    if (!TEXT.test(rel)) {
      put(rel, (p) => copyFileSync(join(src, rel), p));
      continue;
    }
    const text = readFileSync(join(src, rel), "utf8");
    const rewritten = withShared(rel, text);
    if (rewritten === text) put(rel, (p) => copyFileSync(join(src, rel), p));
    else put(rel, (p) => writeFileSync(p, rewritten));
  }
  for (const file of used)
    put(sharedName(repo, file), (p) =>
      copyFileSync(join(repo, SHARED_DIR, file), p),
    );
  if (bundled !== undefined) put("deck.js", (p) => writeFileSync(p, bundled));
  if (m.tracking) copyFileSync(TRACKER, join(out, "deck-tracker.js"));
  const page = renderPage(html, {
    entryTag,
    pdf: m.pdf,
    tracking: m.tracking,
    posthogKey,
  });
  put("index.html", (p) => writeFileSync(p, page));
  return { files: copies.length + used.size + 1, worker: m.worker };
}

/** Builds every project, or every project fronted by `worker`, and the route tables. */
export async function buildAll(repo, { worker, versions } = {}) {
  writeRoutes(repo, versions);
  const root = join(repo, OUT_ROOT);
  for (const dir of readdirSync(root))
    if (
      join(root, dir) !== join(repo, ROUTES_DIR) &&
      (!worker || dir === worker)
    )
      rmSync(join(root, dir), { recursive: true, force: true });
  let projects = 0;
  let files = 0;
  for (const name of listProjects(repo)) {
    if (worker && readManifest(repo, name).worker !== worker) continue;
    const r = await buildProject(repo, name);
    projects++;
    files += r.files;
  }
  return { projects, files };
}
