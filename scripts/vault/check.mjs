// Keyless vault checks, safe for any CI job and the pre-commit hook.
// Each problem names a path or an id, never content.
import { execFileSync } from "node:child_process";
import { readHeader, VaultError } from "./envelope.mjs";
import { classifyVaultPath, PRIVATE_DIR, REMOVED_PATHS } from "./layout.mjs";
import { vaultSource } from "./vault.mjs";

function headerProblem(buf, id) {
  try {
    return { kid: readHeader(buf, id) };
  } catch (e) {
    if (e instanceof VaultError) return { problem: e.message };
    throw e;
  }
}

/** Checks the vault entries themselves: layout, envelope headers and one key id throughout. */
function checkEntries(source, problems) {
  const kids = new Set();
  const seen = new Set();
  for (const path of source.paths) {
    const cls = classifyVaultPath(path);
    if (!cls) {
      problems.push(`unexpected file in the vault: ${path}`);
      continue;
    }
    const h = headerProblem(source.read(path), cls.id);
    if (h.problem) problems.push(h.problem);
    else kids.add(h.kid);
    if (seen.has(cls.id)) problems.push(`file id ${cls.id} appears twice`);
    seen.add(cls.id);
  }
  if (kids.size > 1) problems.push(`vault mixes key ids ${[...kids].sort().join(", ")}; finish the rekey`);
}

/** Nothing decrypted, and no removed plaintext path, may be tracked. */
function checkTracked(repo, removed, problems) {
  const tracked = execFileSync("git", ["ls-files", "-z", "--", PRIVATE_DIR, ...removed], { cwd: repo, stdio: ["ignore", "pipe", "pipe"] })
    .toString("utf8")
    .split("\0")
    .filter(Boolean);
  for (const p of tracked) {
    problems.push(p.startsWith(`${PRIVATE_DIR}/`) ? "a decrypted file is tracked" : `removed plaintext path is tracked: ${p}`);
  }
}

/**
 * Runs every keyless check on the working tree, or on the index with
 * `staged`. Returns a list of problems; empty means the vault is sound.
 */
export function check(repo, { staged = false, removed = REMOVED_PATHS } = {}) {
  const problems = [];
  checkEntries(vaultSource(repo, staged ? ":" : undefined), problems);
  checkTracked(repo, removed, problems);
  return problems;
}
