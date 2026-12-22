#!/usr/bin/env node
// Content vault CLI. Reads keys from SITE_CONTENT_KEY (and SITE_CONTENT_KEY_NEXT
// for rekey) and never prints them. Output is counts and key ids only.
//   keygen --out <file>   write a new key (mode 0600), print only its key id
//   kid                   print the key id of SITE_CONTENT_KEY
//   unseal [--strict] [--force]
//                         decrypt vault/ into .private/src; without a key it
//                         skips, or with --strict exits 1
//   seal [--check]        encrypt .private/src into vault/, formatting files outside
//                         projects/ and shared/ first; --check
//                         only fails when the two differ
//   check [--staged]      keyless checks of vault/ (or the index)
//   diff [<ref>]          plaintext diff of vault/ at <ref> (default HEAD) against
//                         the working tree, for a local terminal only
//   rekey                 re-encrypt everything with SITE_CONTENT_KEY_NEXT
//   clean                 delete .private
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "./check.mjs";
import { deriveKey, generateKey, keyId, parseKey, VaultError } from "./envelope.mjs";
import { clean, keyringFromEnv, materializeDiff, rekey, seal, sealCheck, unseal } from "./vault.mjs";

const TOOL_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function repoRoot() {
  return execFileSync("git", ["rev-parse", "--show-toplevel"], { stdio: ["ignore", "pipe", "pipe"] }).toString("utf8").trim();
}

/** Formats files with the tool repo's prettier and config; no ignore file applies. */
export function prettierFormat(files) {
  if (files.length === 0) return;
  const bin = join(TOOL_ROOT, "node_modules", ".bin", "prettier");
  if (!existsSync(bin)) throw new VaultError("prettier is not installed: run npm ci");
  const res = spawnSync(
    bin,
    [
      "--write",
      "--log-level",
      "warn",
      "--ignore-unknown",
      "--ignore-path",
      "/dev/null",
      "--config",
      join(TOOL_ROOT, "package.json"),
      "--no-editorconfig",
      ...files,
    ],
    { stdio: ["ignore", "ignore", "pipe"], cwd: TOOL_ROOT },
  );
  if (res.status !== 0) {
    const errors = (res.stderr?.toString("utf8").match(/^\[error\]/gm) ?? []).length;
    throw new VaultError(`prettier failed (exit ${res.status}, ${errors} error line(s)); run it on .private/src locally`);
  }
}

/** Only messages written for output are printed; anything else could carry a path or content. */
export function errorLine(e) {
  if (e instanceof VaultError) return `vault: ${e.message}`;
  const code = e?.code ?? (typeof e?.status === "number" ? `exit ${e.status}` : "no code");
  return `vault: unexpected error (${code})`;
}

const flag = (args, name) => args.includes(name);

const commands = {
  keygen(args) {
    const i = args.indexOf("--out");
    const out = i >= 0 ? args[i + 1] : undefined;
    if (!out) throw new VaultError("keygen needs --out <file>");
    const key = generateKey();
    writeFileSync(out, key, { mode: 0o600, flag: "wx" });
    console.log(keyId(deriveKey(parseKey(key))));
  },
  kid() {
    console.log(keyId(keyringFromEnv().primary));
  },
  unseal(args) {
    const ring = keyringFromEnv(process.env, { strict: flag(args, "--strict") });
    if (!ring) {
      console.log("vault: SITE_CONTENT_KEY is not set; skipping unseal");
      return;
    }
    const r = unseal(repoRoot(), ring, { force: flag(args, "--force") });
    console.log(`vault: unsealed ${r.files} file(s), ${r.changed} written`);
  },
  seal(args) {
    const repo = repoRoot();
    const ring = keyringFromEnv();
    if (flag(args, "--check")) {
      const pending = sealCheck(repo, ring);
      if (pending.length) throw new VaultError(`.private/src differs from the vault in ${pending.length} file(s); run seal`);
      console.log("vault: .private/src matches the vault");
      return;
    }
    const r = seal(repo, ring, { format: prettierFormat });
    console.log(`vault: sealed ${r.files} file(s), ${r.changed} vault file(s) changed`);
  },
  check(args) {
    const problems = check(repoRoot(), { staged: flag(args, "--staged") });
    for (const p of problems) console.error(`vault: ${p}`);
    if (problems.length) throw new VaultError(`${problems.length} problem(s)`);
    console.log("vault: check passed");
  },
  diff(args) {
    const repo = repoRoot();
    const ref = args[0] ?? "HEAD";
    const { base } = materializeDiff(repo, keyringFromEnv(), ref);
    try {
      const res = spawnSync("git", ["diff", "--no-index", "--", "a", "b"], { stdio: "inherit", cwd: base });
      if (res.status !== 0 && res.status !== 1) throw new VaultError(`git diff exited ${res.status}`);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  },
  rekey() {
    const r = rekey(repoRoot(), keyringFromEnv());
    console.log(`vault: re-encrypted ${r.files} file(s) with key ${r.kid}`);
    console.log("vault: SITE_CONTENT_KEY_NEXT is now the key; replace SITE_CONTENT_KEY everywhere it is stored");
  },
  clean() {
    clean(repoRoot());
  },
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    if (!Object.hasOwn(commands, cmd ?? "")) {
      throw new VaultError(`unknown command: ${cmd ?? "(none)"}; try ${Object.keys(commands).join(", ")}`);
    }
    commands[cmd](rest);
  } catch (e) {
    console.error(errorLine(e));
    process.exit(1);
  }
}
