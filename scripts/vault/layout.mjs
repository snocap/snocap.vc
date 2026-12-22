// Where each decrypted path lives in the vault.
//
//   .private/src/decks/<deck>/strings.<locale>.json -> vault/decks/<deck>/strings.<locale>.json
//   .private/src/decks/<deck>/<path>                -> vault/decks/<deck>/files/<id>.enc
//   .private/src/workers/<gate dir>/<path>          -> vault/gates/<gate>/<id>.enc
//   .private/src/site/<path>                        -> vault/site/<id>.enc
//   .private/src/ops/<path>                         -> vault/ops/<id>.enc
//
// A file's logical path (relative to .private/src) is sealed inside its
// envelope; the vault filename is only its opaque id.
import { posix } from "node:path";
import { VaultError } from "./envelope.mjs";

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
  "public/deck",
  "public/dataroom",
  "workers/deck-gate",
  "workers/dataroom-gate",
  "workers/link",
  "workers/followup",
  "workers/shared",
];

/** Directories never sealed: tool caches created by running code in .private/src. */
const SKIP_DIRS = new Set(["node_modules", ".wrangler", "dist", ".astro"]);
const SKIP_FILES = new Set([".DS_Store", MARKER]);

const NAME = /^[a-z0-9][a-z0-9-]*$/;
const STRINGS = /^strings\.([a-z]{2}(?:-[A-Z]{2})?)\.json$/;

export function skipDir(name) {
  return SKIP_DIRS.has(name);
}

export function skipFile(name) {
  return SKIP_FILES.has(name);
}

/**
 * Routes a path relative to .private/src. Returns
 * { kind: "strings", vaultPath, deck, locale } or { kind: "file", dir }.
 */
export function route(path) {
  const parts = path.split("/");
  if (parts.some((p) => p === "" || p === "." || p === "..")) {
    throw new VaultError(`unsupported path in .private/src: ${path}`);
  }
  const [top, name, ...rest] = parts;
  if (top === "decks" && NAME.test(name ?? "") && rest.length > 0) {
    const m = rest.length === 1 ? STRINGS.exec(rest[0]) : null;
    if (m) {
      return { kind: "strings", vaultPath: `${VAULT_DIR}/decks/${name}/${rest[0]}`, deck: name, locale: m[1] };
    }
    return { kind: "file", dir: `${VAULT_DIR}/decks/${name}/files` };
  }
  if (top === "workers" && Object.hasOwn(GATES, name ?? "") && rest.length > 0) {
    return { kind: "file", dir: `${VAULT_DIR}/gates/${GATES[name]}` };
  }
  if ((top === "site" || top === "ops") && parts.length > 1) {
    return { kind: "file", dir: `${VAULT_DIR}/${top}` };
  }
  throw new VaultError(`path has no place in the vault: ${path}`);
}

/** Classifies a repo-relative path under vault/, or returns null if it is not a valid vault entry. */
export function classifyVaultPath(path) {
  const parts = path.split("/");
  if (parts[0] !== VAULT_DIR) return null;
  const enc = (name) => /^[0-9a-f]{16}\.enc$/.test(name);
  if (parts[1] === "decks" && NAME.test(parts[2] ?? "")) {
    if (parts.length === 4) {
      const m = STRINGS.exec(parts[3]);
      return m ? { kind: "strings", deck: parts[2], locale: m[1] } : null;
    }
    if (parts.length === 5 && parts[3] === "files" && enc(parts[4])) {
      return { kind: "file", id: parts[4].slice(0, 16) };
    }
    return null;
  }
  if (parts[1] === "gates" && Object.values(GATES).includes(parts[2]) && parts.length === 4 && enc(parts[3])) {
    return { kind: "file", id: parts[3].slice(0, 16) };
  }
  if ((parts[1] === "site" || parts[1] === "ops") && parts.length === 3 && enc(parts[2])) {
    return { kind: "file", id: parts[2].slice(0, 16) };
  }
  return null;
}

export function stringId(deck, locale, key) {
  return `${deck}/${locale}/${key}`;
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
