import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { check } from "./check.mjs";
import { prettierFormat } from "./cli.mjs";
import { deriveKey, fileId, generateKey, keyId, parseKey, sealFile } from "./envelope.mjs";
import { keyringFromEnv, openVault, rekey, seal, sealCheck, unseal, vaultSource } from "./vault.mjs";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "cli.mjs");
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const git = (repo, ...args) => execFileSync("git", args, { cwd: repo }).toString("utf8");

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "vault-test-"));
  dirs.push(dir);
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "test@example.com");
  git(dir, "config", "user.name", "test");
  writeFileSync(join(dir, ".gitignore"), ".private/\n");
  return dir;
}

function put(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

function commit(dir, msg = "c") {
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "--allow-empty", "-m", msg);
}

function cli(dir, env, ...args) {
  return spawnSync("node", [CLI, ...args], {
    cwd: dir,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env },
    encoding: "utf8",
  });
}

/** A repo with a sealed fixture vault committed. */
const SAMPLE_SLIDE = `export const S01 = ({ name }) => (
  <section>
    <T k="s01.title" name={name} />
    <p>{t("s01.body")}</p>
    <img src={img("s01.photo")} alt="" />
  </section>
);
`;

function sealedRepo() {
  const dir = repo();
  const env = { SITE_CONTENT_KEY: generateKey() };
  const ring = keyringFromEnv(env);
  unseal(dir, ring);
  const src = join(dir, ".private/src");
  put(src, "decks/sample/strings.en.json", JSON.stringify({ "s01.title": "Hello {name}", "s01.body": "Body" }));
  put(src, "decks/sample/data/table.json", '{"rows":[1,2,3]}\n');
  put(src, "decks/sample/img/one.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]));
  put(src, "workers/deck-gate/src/index.ts", "export const x = 1;\n");
  put(src, "site/config.json", '{"a":1}\n');
  seal(dir, ring, { format: prettierFormat });
  const imageId = fileId(ring.primary, "decks/sample/img/one.png");
  put(dir, "decks/sample/images.json", JSON.stringify({ "s01.photo": { en: imageId } }, null, 2) + "\n");
  put(dir, "decks/sample/slides/s01.jsx", SAMPLE_SLIDE);
  commit(dir, "seal");
  return { dir, env, ring, src, imageId };
}

test("seal writes only ciphertext with opaque file names", () => {
  const { dir } = sealedRepo();
  const tracked = git(dir, "ls-files").split("\n").filter(Boolean);
  assert.ok(tracked.includes("vault/decks/sample/strings.en.json"));
  for (const p of tracked.filter((p) => p.startsWith("vault/") && p.endsWith(".enc"))) {
    assert.match(p.split("/").at(-1), /^[0-9a-f]{16}\.enc$/);
  }
  const all = tracked
    .filter((p) => p.startsWith("vault/"))
    .map((p) => readFileSync(join(dir, p)))
    .join("");
  for (const word of ["Hello", "Body", "rows", "index.ts", "one.png", "export const"]) {
    assert.ok(!all.includes(word), `plaintext ${word} leaked`);
  }
  assert.equal(statSync(join(dir, ".private")).mode & 0o777, 0o700);
});

test("unseal then seal leaves git status clean", () => {
  const { dir, env } = sealedRepo();
  assert.equal(cli(dir, env, "clean").status, 0);
  assert.ok(!existsSync(join(dir, ".private")));
  const u = cli(dir, env, "unseal", "--strict");
  assert.equal(u.status, 0, u.stderr);
  const s = cli(dir, env, "seal");
  assert.equal(s.status, 0, s.stderr);
  assert.equal(git(dir, "status", "--porcelain"), "");
});

test("seal formats the mirror and a second seal changes nothing", () => {
  const { dir, env, src } = sealedRepo();
  put(src, "site/config.json", '{"a":1,   "b":2}');
  assert.equal(cli(dir, env, "seal").status, 0);
  assert.equal(readFileSync(join(src, "site/config.json"), "utf8"), '{ "a": 1, "b": 2 }\n');
  commit(dir);
  assert.equal(cli(dir, env, "seal").status, 0);
  assert.equal(git(dir, "status", "--porcelain"), "");
});

test("editing one string changes only that catalog", () => {
  const { dir, ring, src } = sealedRepo();
  put(src, "decks/sample/strings.en.json", JSON.stringify({ "s01.title": "Hello {name}", "s01.body": "Changed" }));
  seal(dir, ring);
  assert.deepEqual(git(dir, "diff", "--name-only").trim().split("\n"), ["vault/decks/sample/strings.en.json"]);
  const before = JSON.parse(git(dir, "show", "HEAD:vault/decks/sample/strings.en.json"));
  const now = JSON.parse(readFileSync(join(dir, "vault/decks/sample/strings.en.json"), "utf8"));
  assert.equal(now["s01.title"], before["s01.title"]);
  assert.notEqual(now["s01.body"], before["s01.body"]);
});

test("deleting a file from the mirror removes it from the vault", () => {
  const { dir, ring, src } = sealedRepo();
  rmSync(join(src, "site/config.json"));
  seal(dir, ring);
  assert.equal(readdirSync(join(dir, "vault")).includes("site"), false);
});

test("seal --check fails when the mirror holds unsealed edits", () => {
  const { dir, env, src } = sealedRepo();
  assert.equal(cli(dir, env, "seal", "--check").status, 0);
  put(src, "workers/deck-gate/src/index.ts", "export const x = 2;\n");
  const r = cli(dir, env, "seal", "--check");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /differs from the vault in 1 file/);
  assert.ok(!r.stderr.includes("index.ts"));
});

test("seal --check passes when nothing is unsealed", () => {
  const { dir, ring } = sealedRepo();
  rmSync(join(dir, ".private"), { recursive: true });
  assert.deepEqual(sealCheck(dir, ring), []);
});

test("unseal refuses to overwrite unsealed edits without --force", () => {
  const { dir, ring, src } = sealedRepo();
  put(src, "site/config.json", '{ "a": 9 }\n');
  assert.throws(() => unseal(dir, ring), /1 unsealed edit/);
  unseal(dir, ring, { force: true });
  assert.equal(readFileSync(join(src, "site/config.json"), "utf8"), '{ "a": 1 }\n');
  assert.deepEqual(sealCheck(dir, ring), []);
});

test("seal refuses after the vault moved under an unsealed mirror", () => {
  const { dir, ring, src } = sealedRepo();
  const other = mkdtempSync(join(tmpdir(), "vault-test-"));
  dirs.push(other);
  git(other, "clone", "-q", dir, ".");
  git(other, "config", "user.email", "test@example.com");
  git(other, "config", "user.name", "test");
  unseal(other, ring);
  put(join(other, ".private/src"), "workers/deck-gate/src/index.ts", "export const x = 2;\n");
  seal(other, ring, { format: prettierFormat });
  commit(other, "fix");
  git(dir, "pull", "-q", other, "main");
  put(src, "site/config.json", '{ "a": 3 }\n');
  assert.throws(() => seal(dir, ring, { format: prettierFormat }), /vault changed in 1 file\(s\) since the last unseal/);
  assert.throws(() => unseal(dir, ring), /vault changed since the last unseal and .private\/src has 1 local edit/);
  assert.equal(git(dir, "status", "--porcelain"), "");
});

test("unseal refreshes a mirror without local edits after the vault moved", () => {
  const { dir, ring, src } = sealedRepo();
  put(src, "site/config.json", '{ "a": 4 }\n');
  seal(dir, ring, { format: prettierFormat });
  commit(dir, "edit");
  git(dir, "reset", "-q", "--hard", "HEAD~1");
  assert.deepEqual(unseal(dir, ring).changed, 1);
  assert.equal(readFileSync(join(src, "site/config.json"), "utf8"), '{ "a": 1 }\n');
});

test("seal refuses a key that does not match the vault and uses a matching next key", () => {
  const { dir, env, ring, src } = sealedRepo();
  const stranger = keyringFromEnv({ SITE_CONTENT_KEY: generateKey() });
  put(src, "site/config.json", '{ "a": 5 }\n');
  assert.throws(() => seal(dir, stranger, { format: prettierFormat }), /vault is sealed with key [0-9a-f]{8}, but SITE_CONTENT_KEY is/);
  assert.throws(() => sealCheck(dir, stranger), /vault is sealed with key/);
  const swapped = keyringFromEnv({ SITE_CONTENT_KEY: generateKey(), SITE_CONTENT_KEY_NEXT: env.SITE_CONTENT_KEY });
  seal(dir, swapped, { format: prettierFormat });
  assert.equal(openVault(ring, vaultSource(dir)).get("site/config.json").toString(), '{ "a": 5 }\n');
});

test("unseal keeps tool caches in the mirror", () => {
  const { dir, ring, src } = sealedRepo();
  put(src, "workers/deck-gate/node_modules/pkg/index.js", "x");
  unseal(dir, ring);
  assert.ok(existsSync(join(src, "workers/deck-gate/node_modules/pkg/index.js")));
  assert.deepEqual(sealCheck(dir, ring), []);
});

test("seal refuses without an unsealed mirror", () => {
  const { dir, ring } = sealedRepo();
  rmSync(join(dir, ".private"), { recursive: true });
  assert.throws(() => seal(dir, ring), /run `vault unseal` first/);
});

test("seal refuses a path outside the vault layout", () => {
  const { dir, ring, src } = sealedRepo();
  put(src, "stray.txt", "x");
  assert.throws(() => seal(dir, ring), /no place in the vault/);
});

test("seal refuses when a removed plaintext path is back", () => {
  const { dir, ring } = sealedRepo();
  put(dir, "public/old/index.html", "x");
  assert.throws(() => seal(dir, ring, { removed: ["public/old"] }), /removed plaintext paths are back: public\/old/);
});

test("strict unseal without a key exits 1 naming the secret", () => {
  const { dir } = sealedRepo();
  const r = cli(dir, {}, "unseal", "--strict");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /SITE_CONTENT_KEY is not set/);
});

test("unseal without a key and without --strict skips", () => {
  const { dir } = sealedRepo();
  rmSync(join(dir, ".private"), { recursive: true });
  const r = cli(dir, {}, "unseal");
  assert.equal(r.status, 0);
  assert.ok(!existsSync(join(dir, ".private")));
});

test("unseal with the wrong key names the id, not the content", () => {
  const { dir } = sealedRepo();
  const r = cli(dir, { SITE_CONTENT_KEY: generateKey() }, "unseal", "--force");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /sealed with key [0-9a-f]{8}, which is not available/);
});

test("check passes on a sound vault, staged or not", () => {
  const { dir } = sealedRepo();
  assert.deepEqual(check(dir), []);
  assert.deepEqual(check(dir, { staged: true }), []);
  assert.equal(cli(dir, {}, "check").status, 0);
});

test("check catches a tracked removed plaintext path", () => {
  const { dir } = sealedRepo();
  put(dir, "public/old/index.html", "x");
  git(dir, "add", "public/old/index.html");
  assert.deepEqual(check(dir, { removed: ["public/old"] }), ["removed plaintext path is tracked: public/old/index.html"]);
});

test("check catches a tracked decrypted file", () => {
  const { dir } = sealedRepo();
  git(dir, "add", "-f", ".private/src/site/config.json");
  assert.deepEqual(check(dir, { staged: true }), ["decrypted file is tracked: .private/src/site/config.json"]);
});

test("check catches a plaintext file planted in the vault", () => {
  const { dir } = sealedRepo();
  put(dir, "vault/site/notes.txt", "x");
  assert.deepEqual(check(dir), ["unexpected file in the vault: vault/site/notes.txt"]);
  git(dir, "add", "vault/site/notes.txt");
  assert.deepEqual(check(dir, { staged: true }), ["unexpected file in the vault: vault/site/notes.txt"]);
});

test("check catches an invalid envelope and a plaintext catalog value", () => {
  const { dir } = sealedRepo();
  put(dir, "vault/site/0123456789abcdef.enc", "plaintext");
  const cat = join(dir, "vault/decks/sample/strings.en.json");
  const obj = JSON.parse(readFileSync(cat, "utf8"));
  obj["s01.body"] = "plain words";
  writeFileSync(cat, JSON.stringify(obj));
  const problems = check(dir);
  assert.ok(problems.includes("not a vault envelope: 0123456789abcdef"), problems.join("; "));
  assert.ok(problems.includes("not a vault string: vault/decks/sample/strings.en.json s01.body"), problems.join("; "));
});

test("check catches planted literal text in a template and an unused catalog key", () => {
  const { dir } = sealedRepo();
  put(dir, "decks/sample/slides/s01.jsx", SAMPLE_SLIDE.replace('{t("s01.body")}', "Planted words"));
  assert.deepEqual(check(dir), [
    "decks/sample/slides/s01.jsx:4: literal text in a template",
    "sample/en: string key s01.body is unused",
  ]);
  assert.deepEqual(check(dir, { staged: true }), []);
});

test("check allows only known file kinds under decks/", () => {
  const { dir } = sealedRepo();
  put(dir, "decks/sample/strings.en.json", "{}");
  put(dir, "decks/sample/data.json", "{}");
  put(dir, "decks/sample/img/one.png", "x");
  put(dir, "decks/engine/notes.json", "{}");
  const expected = [
    "not an allowed file under decks/: decks/engine/notes.json",
    "not an allowed file under decks/: decks/sample/data.json",
    "not an allowed file under decks/: decks/sample/img/one.png",
    "not an allowed file under decks/: decks/sample/strings.en.json",
  ];
  assert.deepEqual(check(dir).sort(), expected);
  git(dir, "add", "decks");
  assert.deepEqual(check(dir, { staged: true }).sort(), expected);
});

test("the mirror directory ignores itself without a repo .gitignore entry", () => {
  const { dir } = sealedRepo();
  writeFileSync(join(dir, ".gitignore"), "");
  assert.equal(readFileSync(join(dir, ".private/.gitignore"), "utf8"), "*\n");
  git(dir, "add", "-A");
  assert.equal(git(dir, "ls-files", "--", ".private"), "");
});

test("check --staged reads the index, not the working tree", () => {
  const { dir } = sealedRepo();
  put(dir, "vault/site/notes.txt", "x");
  assert.deepEqual(check(dir, { staged: true }), []);
});

test("check catches an images.json entry with no vault file", () => {
  const { dir } = sealedRepo();
  put(dir, "decks/sample/images.json", JSON.stringify({ "s01.photo": { en: "00000000000000ff" } }));
  assert.deepEqual(check(dir), ["decks/sample/images.json: s01.photo (en) names a missing vault file 00000000000000ff"]);
});

test("rekey renames files, rewrites images.json and keeps the plaintext", () => {
  const { dir, env, ring, imageId } = sealedRepo();
  const plainBefore = openVault(ring, vaultSource(dir));
  const nextKey = generateKey();
  const r = cli(dir, { ...env, SITE_CONTENT_KEY_NEXT: nextKey }, "rekey");
  assert.equal(r.status, 0, r.stderr);
  const next = deriveKey(parseKey(nextKey));
  assert.match(r.stdout, new RegExp(`with key ${keyId(next)}`));

  const newImage = fileId(next, "decks/sample/img/one.png");
  assert.notEqual(newImage, imageId);
  const images = JSON.parse(readFileSync(join(dir, "decks/sample/images.json"), "utf8"));
  assert.equal(images["s01.photo"].en, newImage);
  assert.ok(existsSync(join(dir, `vault/decks/sample/files/${newImage}.enc`)));
  assert.ok(!existsSync(join(dir, `vault/decks/sample/files/${imageId}.enc`)));

  const nextRing = keyringFromEnv({ SITE_CONTENT_KEY: nextKey });
  assert.deepEqual(openVault(nextRing, vaultSource(dir)), plainBefore);
  assert.deepEqual(check(dir), []);
  assert.throws(() => openVault(ring, vaultSource(dir)), /not available/);
});

for (const stopAfter of ["write", "images"]) {
  test(`a rekey interrupted after ${stopAfter} loses nothing and a rerun finishes it`, () => {
    const { dir, ring, env } = sealedRepo();
    const plainBefore = openVault(ring, vaultSource(dir));
    const nextKey = generateKey();
    const both = keyringFromEnv({ ...env, SITE_CONTENT_KEY_NEXT: nextKey });
    assert.equal(rekey(dir, both, { stopAfter }), null);
    assert.deepEqual(openVault(both, vaultSource(dir)), plainBefore);

    const r = rekey(dir, both);
    assert.equal(r.kid, keyId(both.next));
    assert.deepEqual(openVault(keyringFromEnv({ SITE_CONTENT_KEY: nextKey }), vaultSource(dir)), plainBefore);
    assert.deepEqual(check(dir), []);
  });
}

test("rekey keeps the unsealed record usable: seal then needs the next key", () => {
  const { dir, ring, env, src } = sealedRepo();
  const nextKey = generateKey();
  rekey(dir, keyringFromEnv({ ...env, SITE_CONTENT_KEY_NEXT: nextKey }));
  writeFileSync(join(src, "site/config.json"), '{ "a": 2 }\n');
  assert.throws(() => seal(dir, ring), /SITE_CONTENT_KEY is/);
  const promoted = keyringFromEnv({ SITE_CONTENT_KEY: nextKey });
  assert.equal(seal(dir, promoted, { format: prettierFormat }).changed, 1);
  assert.deepEqual(sealCheck(dir, promoted), []);
});

test("openVault refuses one path under two key ids with different content", () => {
  const { dir, ring } = sealedRepo();
  const next = deriveKey(parseKey(generateKey()));
  const { id, envelope } = sealFile(next, "site/config.json", "application/json", Buffer.from('{"a":9}\n'));
  put(dir, `vault/site/${id}.enc`, envelope);
  assert.throws(() => openVault({ primary: ring.primary, next }, vaultSource(dir)), /different content/);
});

test("rekey without a next key refuses", () => {
  const { dir, ring } = sealedRepo();
  assert.throws(() => rekey(dir, ring), /SITE_CONTENT_KEY_NEXT/);
});

test("a half-finished rekey opens with both keys and check flags it", () => {
  const { dir, ring } = sealedRepo();
  const next = deriveKey(parseKey(generateKey()));
  // One file sealed with the next key only, as an interrupted rekey would leave it.
  const { id, envelope } = sealFile(next, "ops/probe.json", "application/json", Buffer.from("{}\n"));
  put(dir, `vault/ops/${id}.enc`, envelope);
  const both = { primary: ring.primary, next };
  assert.throws(() => openVault(ring, vaultSource(dir)), /not available/);
  assert.ok(openVault(both, vaultSource(dir)).size > 0);
  assert.match(check(dir).join("; "), /mixes key ids/);
});

test("diff shows plaintext changes against a ref and cleans up", () => {
  const { dir, env, src } = sealedRepo();
  put(src, "site/config.json", '{ "a": 2 }\n');
  assert.equal(cli(dir, env, "seal").status, 0);
  const r = cli(dir, env, "diff", "HEAD");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /-\{ "a": 1 \}/);
  assert.match(r.stdout, /\+\{ "a": 2 \}/);
  assert.ok(!existsSync(join(dir, ".private/diff")));
});
