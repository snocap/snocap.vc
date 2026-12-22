// The projects' version: a hash of the git tree entries of everything that
// shapes their output. Echoed back as X-Deck-Version; kernelbot's publish.ts
// derives the same value from its git store, so the list below is the contract
// between the two. Self-contained on purpose: publish.ts runs this file alone.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

export class VersionError extends Error {}

export function versionInputs() {
  return [
    "vault/projects",
    "vault/site",
    "scripts/project",
    "scripts/generate-pdf.mjs",
    "scripts/compress-pdf.mjs",
    "scripts/optimize-deck-images.mjs",
    "scripts/check-deck-budget.mjs",
    ".github/workflows/deploy-worker.yml",
    ".github/workflows/unseal",
    ".github/workflows/wrangler-deploy",
    "public/assets/fonts",
    "package-lock.json",
  ];
}

export function projectsVersion(repo, rev = "HEAD") {
  let tree;
  try {
    tree = execFileSync(
      "git",
      ["ls-tree", "-r", rev, "--", ...versionInputs()],
      {
        cwd: repo,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
  } catch (e) {
    throw new VersionError(
      `git ls-tree failed (exit ${e?.status ?? "unknown"})`,
    );
  }
  if (!tree.includes("\tvault/projects/")) {
    throw new VersionError("no projects are tracked");
  }
  return createHash("sha256").update(tree).digest("hex").slice(0, 12);
}
