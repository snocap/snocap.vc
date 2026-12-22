import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { deckVersion, versionInputs } from "./version.mjs";

const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const FILES = {
  "decks/fund/deck.json": "{}",
  "decks/other/deck.json": "{}",
  "decks/engine/index.mjs": "e",
  "decks/shared/deck.css": "s",
  "scripts/deck/build.mjs": "b",
  "vault/decks/fund/a.enc": "a",
  "vault/decks/other/b.enc": "b",
  "vault/site/c.enc": "c",
  "public/assets/fonts/f.woff2": "f",
  "public/assets/hero/h.png": "h",
  "package-lock.json": "{}",
  "scripts/generate-pdf.mjs": "g",
  "scripts/compress-pdf.mjs": "c",
  "scripts/optimize-deck-images.mjs": "o",
  "scripts/check-deck-budget.mjs": "k",
  ".github/workflows/deploy-worker.yml": "w",
  ".github/workflows/unseal/action.yml": "u",
  ".github/workflows/wrangler-deploy/action.yml": "d",
  ".github/workflows/lint-and-build.yml": "l",
  "README.md": "r",
};

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "deck-version-"));
  dirs.push(dir);
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  git("init", "-q");
  for (const [path, content] of Object.entries(FILES)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  const commit = () => {
    git("add", "-A");
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x");
  };
  commit();
  const change = (path) => {
    writeFileSync(join(dir, path), `${Math.random()}`);
    commit();
  };
  return { dir, change };
}

const inputs = [
  "decks/fund/deck.json",
  "decks/engine/index.mjs",
  "decks/shared/deck.css",
  "scripts/deck/build.mjs",
  "vault/decks/fund/a.enc",
  "vault/site/c.enc",
  "public/assets/fonts/f.woff2",
  "package-lock.json",
  "scripts/generate-pdf.mjs",
  "scripts/compress-pdf.mjs",
  "scripts/optimize-deck-images.mjs",
  "scripts/check-deck-budget.mjs",
  ".github/workflows/deploy-worker.yml",
  ".github/workflows/unseal/action.yml",
  ".github/workflows/wrangler-deploy/action.yml",
];
for (const path of inputs) {
  test(`version changes when ${path} changes`, () => {
    const r = repo();
    const before = deckVersion(r.dir, "fund");
    r.change(path);
    assert.notEqual(deckVersion(r.dir, "fund"), before);
  });
}

for (const path of [
  "decks/other/deck.json",
  "vault/decks/other/b.enc",
  "public/assets/hero/h.png",
  ".github/workflows/lint-and-build.yml",
  "README.md",
]) {
  test(`version ignores ${path}`, () => {
    const r = repo();
    const before = deckVersion(r.dir, "fund");
    r.change(path);
    assert.equal(deckVersion(r.dir, "fund"), before);
  });
}

test("version is 12 hex characters and stable across calls", () => {
  const r = repo();
  const v = deckVersion(r.dir, "fund");
  assert.match(v, /^[0-9a-f]{12}$/);
  assert.equal(deckVersion(r.dir, "fund"), v);
});

test("an unknown deck is refused", () => {
  const r = repo();
  assert.throws(() => deckVersion(r.dir, "missing"), /no tracked files/);
});

test("the deck deploy runs on a change to every version input", () => {
  const workflow = readFileSync(
    new URL("../../.github/workflows/deploy-worker.yml", import.meta.url),
    "utf8",
  );
  const paths = [...workflow.matchAll(/^\s+- "([^"]+)"$/gm)].map((m) =>
    m[1].replace(/\/\*\*$/, ""),
  );
  for (const input of versionInputs("fund")) {
    const covered = paths.some((p) => input === p || input.startsWith(`${p}/`));
    assert.ok(covered, `${input} is not a deploy-worker.yml trigger path`);
  }
});
