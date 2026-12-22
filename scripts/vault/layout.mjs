// Where each decrypted path lives in the vault.
//
//   .private/src/projects/<name>/<path>    -> vault/projects/<project id>/<id>.enc
//   .private/src/workers/<gate dir>/<path> -> vault/gates/<gate>/<id>.enc
//   .private/src/shared/<path>             -> vault/shared/<id>.enc
//   .private/src/site/<path>               -> vault/site/<id>.enc
//   .private/src/ops/<path>                -> vault/ops/<id>.enc
//
// A file's logical path (relative to .private/src) is sealed inside its
// envelope; the vault filename is only its opaque id. A project's folder name
// is a keyed id too, so neither names nor paths of projects show in the repo.
import { posix } from "node:path";
import { fileId, VaultError } from "./envelope.mjs";

export const VAULT_DIR = "vault";
export const PRIVATE_DIR = ".private";
export const SRC_DIR = ".private/src";
export const MARKER = ".unsealed";

/** Worker directory under workers/ -> gate name under vault/gates/. */
export const GATES = {
  "deck-gate": "deck",
  "dataroom-gate": "dataroom",
  link: "link",
  followup: "followup",
  shared: "shared",
};

/**
 * Plaintext paths that now live only in the vault. `seal` and `check` refuse
 * while any of them exists in the working tree or the index. Each entry is
 * added in the same change that moves the path into the vault.
 */
export const REMOVED_PATHS = [
  "decks",
  "projects",
  "public/deck",
  "public/dataroom",
  "workers/deck-gate",
  "workers/dataroom-gate",
  "workers/link",
  "workers/followup",
  "workers/shared",
];

/**
 * Tool caches created by running code in .private/src, never sealed: only at
 * the top of .private/src or of a Worker folder, where the tools write them.
 * The same names anywhere else, a project included, are content.
 */
const CACHE_DIRS = new Set(["node_modules", ".wrangler", ".astro"]);
const SKIP_FILES = new Set([".DS_Store", MARKER]);

const NAME = /^[a-z0-9][a-z0-9-]*$/;

/** Folders of .private/src sealed flat into vault/<folder>/. */
const FLAT = new Set(["shared", "site", "ops"]);

/** True for a tool cache; `path` is relative to .private/src. */
export function skipDir(path) {
  const parts = path.split("/");
  if (!CACHE_DIRS.has(parts.at(-1))) return false;
  return parts.length === 1 || (parts.length === 3 && parts[0] === "workers");
}

export function skipFile(name) {
  return SKIP_FILES.has(name);
}

/** The opaque vault folder name of project `name` under key `derived`. */
export function projectId(derived, name) {
  return fileId(derived, `projects/${name}`);
}

/**
 * Routes a path relative to .private/src to its vault directory: { kind: "file", dir }.
 * Project folders are named by `derived`, the key the vault is sealed with.
 * The error names no path, since it can reach CI output.
 */
export function route(path, derived) {
  const parts = path.split("/");
  if (parts.some((p) => p === "" || p === "." || p === "..")) {
    throw new VaultError("a path in .private/src is not a plain relative path");
  }
  const [top, name, ...rest] = parts;
  if (top === "projects" && NAME.test(name ?? "") && rest.length > 0) {
    return { kind: "file", dir: `${VAULT_DIR}/projects/${projectId(derived, name)}` };
  }
  if (top === "workers" && Object.hasOwn(GATES, name ?? "") && rest.length > 0) {
    return { kind: "file", dir: `${VAULT_DIR}/gates/${GATES[name]}` };
  }
  if (FLAT.has(top) && parts.length > 1) {
    return { kind: "file", dir: `${VAULT_DIR}/${top}` };
  }
  throw new VaultError("a path in .private/src has no place in the vault");
}

/** Classifies a repo-relative path under vault/, or returns null if it is not a valid vault entry. */
export function classifyVaultPath(path) {
  const parts = path.split("/");
  if (parts[0] !== VAULT_DIR || parts.length < 3) return null;
  const name = parts[parts.length - 1];
  if (!/^[0-9a-f]{16}\.enc$/.test(name)) return null;
  const file = { kind: "file", id: name.slice(0, 16) };
  if (parts[1] === "projects" && /^[0-9a-f]{16}$/.test(parts[2] ?? "") && parts.length === 4) return file;
  if (parts[1] === "gates" && Object.values(GATES).includes(parts[2]) && parts.length === 4) return file;
  if (FLAT.has(parts[1]) && parts.length === 3) return file;
  return null;
}

const MIME = {
  ".json": "application/json",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".jsx": "text/javascript",
  ".ts": "text/typescript",
  ".tsx": "text/typescript",
  ".html": "text/html",
  ".css": "text/css",
  ".md": "text/markdown",
  ".txt": "text/plain",
  ".toml": "application/toml",
  ".sql": "application/sql",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".woff2": "font/woff2",
};

export function mimeFor(path) {
  return MIME[posix.extname(path).toLowerCase()] ?? "application/octet-stream";
}
