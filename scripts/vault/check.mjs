// Keyless vault checks, safe for any CI job and the pre-commit hook.
// Each problem names a path or an id, never content.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readHeader, VaultError } from "./envelope.mjs";
import { classifyVaultPath, PRIVATE_DIR, REMOVED_PATHS, VAULT_DIR } from "./layout.mjs";
import { checkTemplates, isTemplate } from "./templates.mjs";
import { vaultSource } from "./vault.mjs";

const B64URL = /^[A-Za-z0-9_-]+$/;

function headerProblem(buf, id) {
  try {
    return { kid: readHeader(buf, id) };
  } catch (e) {
    if (e instanceof VaultError) return { problem: e.message };
    throw e;
  }
}

/** Checks the vault entries themselves: layout, envelope headers and one key id throughout. */
function checkEntries(source, problems, stringKeys) {
  const kids = new Set();
  const fileIds = new Map();
  for (const path of source.paths) {
    const cls = classifyVaultPath(path);
    if (!cls) {
      problems.push(`unexpected file in the vault: ${path}`);
      continue;
    }
    const buf = source.read(path);
    if (cls.kind === "file") {
      const h = headerProblem(buf, cls.id);
      if (h.problem) problems.push(h.problem);
      else kids.add(h.kid);
      if (fileIds.has(cls.id)) problems.push(`file id ${cls.id} appears twice`);
      fileIds.set(cls.id, path);
      continue;
    }
    let obj;
    try {
      obj = JSON.parse(buf.toString("utf8"));
    } catch {
      problems.push(`not valid JSON: ${path}`);
      continue;
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
      problems.push(`not a JSON object: ${path}`);
      continue;
    }
    if (cls.kind === "strings") {
      stringKeys[cls.deck] ??= {};
      stringKeys[cls.deck][cls.locale] = Object.keys(obj);
    }
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value !== "string" || !B64URL.test(value)) {
        problems.push(`not a vault string: ${path} ${key}`);
        continue;
      }
      const h = headerProblem(Buffer.from(value, "base64url"), `${path} ${key}`);
      if (h.problem) problems.push(h.problem);
      else kids.add(h.kid);
    }
  }
  if (kids.size > 1) problems.push(`vault mixes key ids ${[...kids].sort().join(", ")}; finish the rekey`);
  return fileIds;
}

/** What may sit under decks/: templates, deck.json, images.json, and the engine and shared code. */
const DECK_FILE = [
  /^decks\/(?!engine\/|shared\/)[^/]+\/(?:deck|images)\.json$/,
  /^decks\/(?!engine\/|shared\/)[^/]+\/slides\/[^/]+\.jsx$/,
  /^decks\/engine\/[^/]+\.mjs$/,
  /^decks\/shared\/[^/]+\.(?:js|css)$/,
];

/** Repo paths and text of every file under decks/, from the index with `staged`. */
function readDecks(repo, staged, problems) {
  const git = (...args) => execFileSync("git", args, { cwd: repo }).toString("utf8");
  const list = staged ? git("ls-files", "-z", "--", "decks").split("\0").filter(Boolean) : listDecks(repo);
  for (const p of list) {
    if (!DECK_FILE.some((re) => re.test(p))) problems.push(`not an allowed file under decks/: ${p}`);
  }
  const wanted = list.filter((p) => isTemplate(p) || /^decks\/[^/]+\/(?:images|deck)\.json$/.test(p));
  return new Map(wanted.map((p) => [p, staged ? git("cat-file", "blob", `:${p}`) : readFileSync(join(repo, p), "utf8")]));
}

/** Every images.json entry must name a file in its deck's vault folder. Returns deck -> image keys. */
function checkImages(files, fileIds, problems) {
  const keys = {};
  for (const [path, text] of files) {
    if (!/^decks\/[^/]+\/images\.json$/.test(path)) continue;
    const deck = path.split("/")[1];
    let images;
    try {
      images = JSON.parse(text);
    } catch {
      problems.push(`not valid JSON: ${path}`);
      continue;
    }
    keys[deck] = Object.keys(images ?? {});
    for (const [key, locales] of Object.entries(images ?? {})) {
      for (const [locale, id] of Object.entries(locales ?? {})) {
        if (fileIds.get(id) !== `${VAULT_DIR}/decks/${deck}/files/${id}.enc`) {
          problems.push(`${path}: ${key} (${locale}) names a missing vault file ${id}`);
        }
      }
    }
  }
  return keys;
}

function listDecks(repo) {
  const dir = join(repo, "decks");
  if (!existsSync(dir)) return [];
  return execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "decks"], {
    cwd: repo,
  })
    .toString("utf8")
    .split("\0")
    .filter((p) => p && existsSync(join(repo, p)));
}

/** Nothing decrypted, and no removed plaintext path, may be tracked. */
function checkTracked(repo, removed, problems) {
  const tracked = execFileSync("git", ["ls-files", "-z", "--", PRIVATE_DIR, ...removed], { cwd: repo })
    .toString("utf8")
    .split("\0")
    .filter(Boolean);
  for (const p of tracked) {
    problems.push(p.startsWith(`${PRIVATE_DIR}/`) ? `decrypted file is tracked: ${p}` : `removed plaintext path is tracked: ${p}`);
  }
}

/**
 * Runs every keyless check on the working tree, or on the index with
 * `staged`. Returns a list of problems; empty means the vault is sound.
 */
export function check(repo, { staged = false, removed = REMOVED_PATHS } = {}) {
  const problems = [];
  const stringKeys = {};
  const fileIds = checkEntries(vaultSource(repo, staged ? ":" : undefined), problems, stringKeys);
  const files = readDecks(repo, staged, problems);
  const imageKeys = checkImages(files, fileIds, problems);
  const catalogs = {};
  for (const deck of new Set([...Object.keys(stringKeys), ...Object.keys(imageKeys)])) {
    catalogs[deck] = { strings: stringKeys[deck] ?? {}, images: imageKeys[deck] ?? null };
  }
  problems.push(...checkTemplates(files, catalogs));
  checkTracked(repo, removed, problems);
  return problems;
}
