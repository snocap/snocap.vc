// A deck's version: a hash of the git tree entries of everything that shapes
// its output. Echoed back as X-Deck-Version; publish.ts derives the same value
// from the git store, so the list below is the contract between the two.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

export function versionInputs(deck) {
  return [
    `decks/${deck}`,
    "decks/engine",
    "decks/shared",
    "scripts/deck",
    "scripts/generate-pdf.mjs",
    "scripts/compress-pdf.mjs",
    "scripts/optimize-deck-images.mjs",
    "scripts/check-deck-budget.mjs",
    ".github/workflows/deploy-worker.yml",
    ".github/workflows/unseal",
    ".github/workflows/wrangler-deploy",
    `vault/decks/${deck}`,
    "vault/site",
    "public/assets/fonts",
    "package-lock.json",
  ];
}

export function deckVersion(repo, deck, rev = "HEAD") {
  const tree = execFileSync(
    "git",
    ["ls-tree", "-r", rev, "--", ...versionInputs(deck)],
    { cwd: repo, encoding: "utf8" },
  );
  if (!tree.includes(`\tdecks/${deck}/`)) {
    throw new Error(`no tracked files for deck ${deck} at ${rev}`);
  }
  return createHash("sha256").update(tree).digest("hex").slice(0, 12);
}
