// Vault operations over a repository root. Plaintext trees are Map<path, Buffer>
// keyed by path relative to .private/src; vault trees are Map<path, Buffer>
// keyed by repo-relative path under vault/.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  deriveKey,
  fileId,
  keyId,
  openFile,
  openString,
  parseKey,
  readHeader,
  sealFile,
  sealString,
  VaultError,
} from "./envelope.mjs";
import {
  classifyVaultPath,
  MARKER,
  mimeFor,
  PRIVATE_DIR,
  REMOVED_PATHS,
  route,
  skipDir,
  skipFile,
  SRC_DIR,
  stringId,
  VAULT_DIR,
} from "./layout.mjs";

/** The primary key plus an optional next key; envelopes open with whichever matches their kid. */
export function keyringFromEnv(env = process.env, { strict = true } = {}) {
  const primary = env.SITE_CONTENT_KEY;
  if (!primary) {
    if (strict) throw new VaultError("SITE_CONTENT_KEY is not set");
    return null;
  }
  const ring = { primary: deriveKey(parseKey(primary)), next: null };
  if (env.SITE_CONTENT_KEY_NEXT) ring.next = deriveKey(parseKey(env.SITE_CONTENT_KEY_NEXT));
  return ring;
}

function keyFor(ring, kid, id) {
  for (const k of [ring.primary, ring.next]) if (k && keyId(k) === kid) return k;
  throw new VaultError(`envelope ${id} was sealed with key ${kid}, which is not available`);
}

/** Canonical plaintext form of a strings catalog: sorted keys, two-space JSON. */
export function canonicalStrings(obj) {
  const sorted = Object.fromEntries(Object.keys(obj).sort().map((k) => [k, obj[k]]));
  return Buffer.from(JSON.stringify(sorted, null, 2) + "\n", "utf8");
}

function parseStrings(buf, label) {
  let obj;
  try {
    obj = JSON.parse(buf.toString("utf8"));
  } catch {
    throw new VaultError(`not valid JSON: ${label}`);
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new VaultError(`not a JSON object: ${label}`);
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v !== "string") throw new VaultError(`value is not a string: ${label} ${k}`);
  }
  return obj;
}

// ---- reading trees ------------------------------------------------------

function walk(root, rel = "", out = [], { skip = true } = {}) {
  const dir = join(root, rel);
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (!skip || !skipDir(entry.name)) walk(root, path, out, { skip });
    } else if (entry.isFile()) {
      if (!skip || !skipFile(entry.name)) out.push(path);
    } else {
      throw new VaultError(`not a regular file: ${path}`);
    }
  }
  return out;
}

/** Reads the decrypted mirror. */
export function readPlainTree(repo) {
  const root = join(repo, SRC_DIR);
  const tree = new Map();
  if (!existsSync(root)) return tree;
  for (const path of walk(root, "")) tree.set(path, readFileSync(join(root, path)));
  return tree;
}

/** A source of vault files: the working tree, the index (":") or a commit. */
export function vaultSource(repo, ref) {
  if (ref === undefined) {
    const root = join(repo, VAULT_DIR);
    const paths = existsSync(root) ? walk(root, "", [], { skip: false }).map((p) => `${VAULT_DIR}/${p}`) : [];
    return { paths, read: (p) => readFileSync(join(repo, p)) };
  }
  const git = (...args) => execFileSync("git", args, { cwd: repo, maxBuffer: 1 << 30 });
  const list =
    ref === ":"
      ? git("ls-files", "-z", "--", VAULT_DIR)
      : git("ls-tree", "-r", "-z", "--name-only", ref, "--", VAULT_DIR);
  const paths = list.toString("utf8").split("\0").filter(Boolean);
  const prefix = ref === ":" ? ":" : `${ref}:`;
  return { paths, read: (p) => git("cat-file", "blob", `${prefix}${p}`) };
}

/** Decrypts every vault entry in `source` into a plaintext tree. */
export function openVault(ring, source) {
  const tree = new Map();
  for (const path of source.paths) {
    const cls = classifyVaultPath(path);
    if (!cls) throw new VaultError(`unexpected file in the vault: ${path}`);
    const buf = source.read(path);
    if (cls.kind === "strings") {
      const sealed = parseStrings(buf, path);
      const plain = {};
      for (const [key, value] of Object.entries(sealed)) {
        const id = stringId(cls.deck, cls.locale, key);
        const kid = readHeader(Buffer.from(value, "base64url"), id);
        plain[key] = openString(keyFor(ring, kid, id), id, value);
      }
      tree.set(`decks/${cls.deck}/strings.${cls.locale}.json`, canonicalStrings(plain));
    } else {
      const kid = readHeader(buf, cls.id);
      const file = openFile(keyFor(ring, kid, cls.id), cls.id, buf);
      const expected = route(file.path);
      if (expected.kind !== "file" || `${expected.dir}/${cls.id}.enc` !== path) {
        throw new VaultError(`file envelope ${cls.id} is stored in the wrong place`);
      }
      // An interrupted rekey leaves a path under both key ids; the copies must agree.
      if (tree.has(file.path) && !tree.get(file.path).equals(file.bytes)) {
        throw new VaultError(`file envelope ${cls.id} duplicates another entry with different content`);
      }
      tree.set(file.path, file.bytes);
    }
  }
  return tree;
}

/** Encrypts a plaintext tree with `key` into a vault tree. */
export function sealTree(key, plain) {
  const vault = new Map();
  for (const [path, bytes] of plain) {
    const r = route(path);
    if (r.kind === "strings") {
      const obj = parseStrings(bytes, path);
      const sealed = {};
      for (const k of Object.keys(obj).sort()) sealed[k] = sealString(key, stringId(r.deck, r.locale, k), obj[k]);
      vault.set(r.vaultPath, Buffer.from(JSON.stringify(sealed, null, 2) + "\n", "utf8"));
    } else {
      const { id, envelope } = sealFile(key, path, mimeFor(path), bytes);
      vault.set(`${r.dir}/${id}.enc`, envelope);
    }
  }
  return vault;
}

// ---- writing trees ------------------------------------------------------

function ensurePrivateDirs(repo) {
  for (const d of [PRIVATE_DIR, SRC_DIR]) {
    mkdirSync(join(repo, d), { recursive: true, mode: 0o700 });
    chmodSync(join(repo, d), 0o700);
  }
  // Ignores itself on every branch, including ones whose .gitignore predates it.
  writeFileSync(join(repo, PRIVATE_DIR, ".gitignore"), "*\n", { mode: 0o600 });
}

/**
 * Makes `root` hold exactly `tree` (paths relative to root). Writes first and
 * deletes after, so an interruption never leaves a file missing. With `keep`,
 * stale files stay. Returns the number of files changed.
 */
function syncDir(root, tree, { mode, skip = false, keep = false } = {}) {
  let changed = 0;
  const existing = existsSync(root) ? walk(root, "", [], { skip }) : [];
  for (const [path, bytes] of tree) {
    const file = join(root, path);
    if (existsSync(file) && readFileSync(file).equals(bytes)) continue;
    mkdirSync(dirname(file), { recursive: true, ...(mode ? { mode: 0o700 } : {}) });
    writeFileSync(file, bytes, mode ? { mode } : undefined);
    changed++;
  }
  if (keep) return changed;
  for (const path of existing) {
    if (!tree.has(path)) {
      rmSync(join(root, path));
      changed++;
    }
  }
  removeEmptyDirs(root);
  return changed;
}

function removeEmptyDirs(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const sub = join(dir, entry.name);
      removeEmptyDirs(sub);
      if (readdirSync(sub).length === 0) rmSync(sub, { recursive: true });
    }
  }
}

function writeVault(repo, vault, { keep = false } = {}) {
  const strip = (m) => new Map([...m].map(([p, b]) => [p.slice(VAULT_DIR.length + 1), b]));
  return syncDir(join(repo, VAULT_DIR), strip(vault), { keep });
}

/** Paths whose plaintext differs between the vault and the mirror. */
export function changedPaths(a, b) {
  const out = [];
  for (const p of new Set([...a.keys(), ...b.keys()])) {
    if (!a.has(p) || !b.has(p) || !a.get(p).equals(b.get(p))) out.push(p);
  }
  return out.sort();
}

// ---- guards -------------------------------------------------------------

/** Removed plaintext paths present in the working tree or tracked in the index. */
export function reappearedPaths(repo, removed = REMOVED_PATHS) {
  if (removed.length === 0) return [];
  const tracked = execFileSync("git", ["ls-files", "-z", "--", ...removed], { cwd: repo })
    .toString("utf8")
    .split("\0")
    .filter(Boolean);
  const present = removed.filter((p) => existsSync(join(repo, p)));
  return [...new Set([...present, ...tracked])].sort();
}

function refuseReappeared(repo, removed) {
  const hits = reappearedPaths(repo, removed);
  if (hits.length) throw new VaultError(`removed plaintext paths are back: ${hits.join(", ")}`);
}

// ---- unsealed state -----------------------------------------------------

const digest = (buf) => createHash("sha256").update(buf).digest("hex");

/** Hash of each vault file, keyed by repo path. */
function vaultHashes(source) {
  return Object.fromEntries(source.paths.map((p) => [p, digest(source.read(p))]));
}

/** Hash of each mirror file, keyed by mirror path. */
function plainHashes(tree) {
  return Object.fromEntries([...tree].map(([p, b]) => [p, digest(b)]));
}

/** Keys of two hash records whose values differ. */
function differing(a, b) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();
}

/** Records the vault state the mirror was made from, and the mirror itself, in .unsealed. */
function writeMarker(repo, kid, source, plain, plainRecord = plainHashes(plain)) {
  const record = { kid, vault: vaultHashes(source), plain: plainRecord };
  writeFileSync(join(repo, SRC_DIR, MARKER), JSON.stringify(record) + "\n", { mode: 0o600 });
}

/** The .unsealed record; null when there is none or it predates the recorded state. */
function readMarker(repo) {
  const file = join(repo, SRC_DIR, MARKER);
  if (!existsSync(file)) return null;
  try {
    const record = JSON.parse(readFileSync(file, "utf8"));
    return record && typeof record.vault === "object" && typeof record.plain === "object" ? record : null;
  } catch {
    return null;
  }
}

/** Every key id used in the vault. */
export function vaultKids(source) {
  const kids = new Set();
  for (const path of source.paths) {
    const cls = classifyVaultPath(path);
    if (!cls) throw new VaultError(`unexpected file in the vault: ${path}`);
    const buf = source.read(path);
    if (cls.kind === "strings") {
      for (const [key, value] of Object.entries(parseStrings(buf, path))) {
        kids.add(readHeader(Buffer.from(value, "base64url"), stringId(cls.deck, cls.locale, key)));
      }
    } else {
      kids.add(readHeader(buf, cls.id));
    }
  }
  return kids;
}

/**
 * The key the vault is sealed with: the primary, or the next key when the
 * vault already uses it. An empty vault takes the primary.
 */
export function sealingKey(ring, source) {
  const kids = [...vaultKids(source)].sort();
  if (kids.length === 0) return ring.primary;
  if (kids.length > 1) throw new VaultError(`vault mixes key ids ${kids.join(", ")}; finish the rekey first`);
  for (const k of [ring.primary, ring.next]) if (k && keyId(k) === kids[0]) return k;
  throw new VaultError(
    `vault is sealed with key ${kids[0]}, but SITE_CONTENT_KEY is ${keyId(ring.primary)}; use the vault's key (or set it as SITE_CONTENT_KEY_NEXT)`,
  );
}

// ---- commands -----------------------------------------------------------

/**
 * Writes the decrypted mirror. Refuses to overwrite a mirror holding edits
 * that are not sealed yet unless `force` is set.
 */
export function unseal(repo, ring, { force = false } = {}) {
  const source = vaultSource(repo);
  const plain = openVault(ring, source);
  if (!force && existsSync(join(repo, SRC_DIR, MARKER))) {
    const mirror = readPlainTree(repo);
    const record = readMarker(repo);
    if (record) {
      const edits = differing(record.plain, plainHashes(mirror));
      const moved = differing(record.vault, vaultHashes(source)).length > 0;
      if (edits.length && moved) {
        throw new VaultError(
          `the vault changed since the last unseal and .private/src has ${edits.length} local edit(s); copy them aside, unseal --force, then reapply them`,
        );
      }
      if (edits.length) {
        throw new VaultError(`.private/src has ${edits.length} unsealed edit(s); seal them or pass --force`);
      }
    } else {
      const pending = changedPaths(plain, mirror);
      if (pending.length) {
        throw new VaultError(`.private/src differs from the vault in ${pending.length} file(s); seal them or pass --force`);
      }
    }
  }
  ensurePrivateDirs(repo);
  const changed = syncDir(join(repo, SRC_DIR), plain, { mode: 0o600, skip: true });
  writeMarker(repo, keyId(ring.primary), source, plain);
  return { files: plain.size, changed };
}

/** Refuses to seal over a vault that changed after the mirror was made from it. */
function refuseMovedVault(repo, source) {
  const record = readMarker(repo);
  if (!record) throw new VaultError("the unsealed mirror records no vault state; unseal again before sealing");
  const moved = differing(record.vault, vaultHashes(source));
  if (moved.length) {
    throw new VaultError(
      `the vault changed in ${moved.length} file(s) since the last unseal; unseal again (copy local edits aside first) before sealing`,
    );
  }
}

/**
 * Formats the mirror, then encrypts it with the primary key. Only changed
 * entries are rewritten; entries deleted from the mirror leave the vault.
 */
export function seal(repo, ring, { format, removed = REMOVED_PATHS } = {}) {
  if (!existsSync(join(repo, SRC_DIR, MARKER))) {
    throw new VaultError("no unsealed mirror: run `vault unseal` first");
  }
  refuseReappeared(repo, removed);
  const before = vaultSource(repo);
  const key = sealingKey(ring, before);
  refuseMovedVault(repo, before);
  let plain = readPlainTree(repo);
  if (format) {
    format([...plain.keys()].map((p) => join(repo, SRC_DIR, p)));
    plain = readPlainTree(repo);
  }
  for (const [path, bytes] of plain) {
    if (route(path).kind === "strings") {
      const canon = canonicalStrings(parseStrings(bytes, path));
      if (!canon.equals(bytes)) {
        writeFileSync(join(repo, SRC_DIR, path), canon, { mode: 0o600 });
        plain.set(path, canon);
      }
    }
  }
  const changed = writeVault(repo, sealTree(key, plain));
  writeMarker(repo, keyId(key), vaultSource(repo), plain);
  return { files: plain.size, changed };
}

/** Plaintext paths where the mirror and the vault disagree; empty when there is no mirror. */
export function sealCheck(repo, ring) {
  if (!existsSync(join(repo, SRC_DIR, MARKER))) return [];
  const source = vaultSource(repo);
  sealingKey(ring, source);
  return changedPaths(openVault(ring, source), readPlainTree(repo));
}

/**
 * Re-encrypts the whole vault with ring.next. File ids derive from the key,
 * so files are renamed and every decks/<deck>/images.json is rewritten.
 * Order: new envelopes, then images.json, then the old envelopes go, so a
 * rerun after any interruption still finds every file. The result is reopened
 * with the next key alone and compared before rekey reports success.
 * `stopAfter` ("write" | "images") simulates an interruption in tests.
 */
export function rekey(repo, ring, { stopAfter } = {}) {
  if (!ring.next) throw new VaultError("rekey needs SITE_CONTENT_KEY_NEXT");
  const source = vaultSource(repo);
  const record = existsSync(join(repo, SRC_DIR, MARKER)) ? readMarker(repo) : null;
  const plain = openVault(ring, source);
  // Compared by plaintext, not envelope hashes, so a rerun after an interrupted rekey passes.
  if (record && differing(record.plain, plainHashes(plain)).length) {
    throw new VaultError("the vault changed since the last unseal; unseal again before rekey");
  }
  const newId = new Map();
  for (const path of plain.keys()) {
    if (route(path).kind !== "file") continue;
    const next = fileId(ring.next, path);
    for (const k of [ring.primary, ring.next]) newId.set(fileId(k, path), next);
  }
  const vault = sealTree(ring.next, plain);
  writeVault(repo, vault, { keep: true });
  if (stopAfter === "write") return null;
  const images = rewriteImageIds(repo, newId);
  if (stopAfter === "images") return null;
  writeVault(repo, vault);

  const after = vaultSource(repo);
  const lost = changedPaths(plain, openVault({ primary: ring.next }, after));
  if (lost.length) throw new VaultError(`rekey check failed: ${lost.length} file(s) differ after re-encryption`);
  if (record) writeMarker(repo, keyId(ring.next), after, null, record.plain);
  return { files: plain.size, kid: keyId(ring.next), images };
}

/** Rewrites image ids in every decks/<deck>/images.json. Returns how many files changed. */
export function rewriteImageIds(repo, newId) {
  const decks = join(repo, "decks");
  if (!existsSync(decks)) return 0;
  let changed = 0;
  for (const deck of readdirSync(decks, { withFileTypes: true })) {
    const file = join(decks, deck.name, "images.json");
    if (!deck.isDirectory() || !existsSync(file)) continue;
    const images = JSON.parse(readFileSync(file, "utf8"));
    let touched = false;
    for (const locales of Object.values(images)) {
      for (const [locale, id] of Object.entries(locales)) {
        if (!newId.has(id)) throw new VaultError(`images.json in ${deck.name} names a missing file ${id}`);
        if (newId.get(id) !== id) {
          locales[locale] = newId.get(id);
          touched = true;
        }
      }
    }
    if (touched) {
      writeFileSync(file, JSON.stringify(images, null, 2) + "\n");
      changed++;
    }
  }
  return changed;
}

/** Writes the plaintext of the vault at `ref` and in the working tree to two private temp dirs. */
export function materializeDiff(repo, ring, ref) {
  ensurePrivateDirs(repo);
  const base = join(repo, PRIVATE_DIR, "diff");
  rmSync(base, { recursive: true, force: true });
  mkdirSync(base, { mode: 0o700 });
  const a = join(base, "a");
  const b = join(base, "b");
  syncDir(a, openVault(ring, vaultSource(repo, ref)), { mode: 0o600 });
  syncDir(b, openVault(ring, vaultSource(repo)), { mode: 0o600 });
  mkdirSync(a, { recursive: true, mode: 0o700 });
  mkdirSync(b, { recursive: true, mode: 0o700 });
  return { base };
}

export function clean(repo) {
  rmSync(join(repo, PRIVATE_DIR), { recursive: true, force: true });
}
