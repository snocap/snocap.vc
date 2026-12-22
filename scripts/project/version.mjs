// Each project's version: a hash of the git tree entries of everything that
// shapes its output, which is the shared inputs below, the project's own
// vault folder and the shared private folder. The gate echoes it back as
// X-Deck-Version for that project's paths; kernelbot's publish.ts derives the
// same values from its git store, so this file is the contract between the
// two. Self-contained on purpose: publish.ts runs this file alone, without
// the key, so a project is named here by its opaque vault folder id.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

export class VersionError extends Error {}

const PROJECTS = "vault/projects";

/** Inputs every project's version covers. */
export function versionInputs() {
  return [
    "vault/shared",
    "vault/site",
    "scripts/project",
    "scripts/generate-pdf.mjs",
    "scripts/compress-pdf.mjs",
    "scripts/optimize-deck-images.mjs",
    "scripts/check-deck-budget.mjs",
    ".github/workflows/deploy-worker.yml",
    ".github/workflows/unseal",
    ".github/workflows/project-build",
    ".github/workflows/wrangler-deploy",
    "public/assets/fonts",
    "package-lock.json",
  ];
}

function lsTree(repo, rev, paths, nameOnly = false) {
  try {
    return execFileSync(
      "git",
      [
        "ls-tree",
        "-r",
        ...(nameOnly ? ["--name-only"] : []),
        rev,
        "--",
        ...paths,
      ],
      { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
  } catch (e) {
    throw new VersionError(
      `git ls-tree failed (exit ${e?.status ?? "unknown"})`,
    );
  }
}

/** The vault folder ids of the projects tracked at `rev`. */
export function trackedProjects(repo, rev = "HEAD") {
  const ids = lsTree(repo, rev, [PROJECTS], true)
    .split("\n")
    .map((p) => p.split("/")[2])
    .filter((id) => /^[0-9a-f]{16}$/.test(id ?? ""));
  return [...new Set(ids)].sort();
}

/** The version of the project in vault folder `id` at `rev`. */
export function projectVersion(repo, id, rev = "HEAD") {
  if (!/^[0-9a-f]{16}$/.test(id ?? ""))
    throw new VersionError("a project id is 16 hex characters");
  const tree = lsTree(repo, rev, [...versionInputs(), `${PROJECTS}/${id}`]);
  if (!tree.includes(`\t${PROJECTS}/${id}/`))
    throw new VersionError("the project is not tracked");
  return createHash("sha256").update(tree).digest("hex").slice(0, 12);
}

/** The version of every project tracked at `rev`, one per vault folder. */
export function projectVersions(repo, rev = "HEAD") {
  const ids = trackedProjects(repo, rev);
  if (ids.length === 0) throw new VersionError("no projects are tracked");
  return ids.map((id) => projectVersion(repo, id, rev));
}
