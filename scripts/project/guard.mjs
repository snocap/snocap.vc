// Keeps private projects out of the public Pages build. The manifests are read
// from the vault in memory (nothing is unsealed to disk), so this needs
// SITE_CONTENT_KEY on its one step.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { keyringFromEnv, openVault, vaultSource } from "../vault/vault.mjs";
import { BuildError, MANIFEST } from "./build.mjs";

/**
 * Counts the project paths checked and how many of them exist under `dist`,
 * as a file or folder or as the `.html` page Pages serves at that URL.
 */
export function pagesGuard(repo, dist, { env = process.env } = {}) {
  if (!existsSync(join(dist, "index.html")))
    throw new BuildError("no Pages build to check");
  const plain = openVault(keyringFromEnv(env), vaultSource(repo));
  let checked = 0;
  let found = 0;
  for (const [path, bytes] of plain) {
    if (
      !/^projects\/[^/]+\/[^/]+$/.test(path) ||
      !path.endsWith(`/${MANIFEST}`)
    )
      continue;
    let m;
    try {
      m = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw new BuildError(`${MANIFEST} is not valid JSON`);
    }
    for (const p of [m.path, m.pdf].filter((p) => typeof p === "string")) {
      checked++;
      const rel = p.replace(/^\/+|\/+$/g, "");
      if (rel && [rel, `${rel}.html`].some((r) => existsSync(join(dist, r))))
        found++;
    }
  }
  return { checked, found };
}
