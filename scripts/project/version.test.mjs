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
import {
  projectVersion,
  projectVersions,
  trackedProjects,
  versionInputs,
} from "./version.mjs";

const A = "0123456789abcdef";
const B = "fedcba9876543210";

const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const FILES = {
  "scripts/project/build.mjs": "b",
  "vault/projects/0123456789abcdef/a.enc": "a",
  "vault/projects/fedcba9876543210/b.enc": "b",
  "vault/gates/deck/e.enc": "e",
  "vault/site/c.enc": "c",
  "vault/shared/s.enc": "s",
  "public/assets/fonts/f.woff2": "f",
  "public/assets/hero/h.png": "h",
  "package-lock.json": "{}",
  "scripts/generate-pdf.mjs": "g",
  "scripts/compress-pdf.mjs": "c",
  "scripts/optimize-deck-images.mjs": "o",
  "scripts/check-deck-budget.mjs": "k",
  ".github/workflows/deploy-worker.yml": "w",
  ".github/workflows/unseal/action.yml": "u",
  ".github/workflows/project-build/action.yml": "p",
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
  "scripts/project/build.mjs",
  "vault/shared/s.enc",
  "vault/site/c.enc",
  "public/assets/fonts/f.woff2",
  "package-lock.json",
  "scripts/generate-pdf.mjs",
  "scripts/compress-pdf.mjs",
  "scripts/optimize-deck-images.mjs",
  "scripts/check-deck-budget.mjs",
  ".github/workflows/deploy-worker.yml",
  ".github/workflows/unseal/action.yml",
  ".github/workflows/project-build/action.yml",
  ".github/workflows/wrangler-deploy/action.yml",
];
for (const path of inputs) {
  test(`every project's version changes when ${path} changes`, () => {
    const r = repo();
    const before = [projectVersion(r.dir, A), projectVersion(r.dir, B)];
    r.change(path);
    assert.notEqual(projectVersion(r.dir, A), before[0]);
    assert.notEqual(projectVersion(r.dir, B), before[1]);
  });
}

test("a change in one project's folder changes only that project's version", () => {
  const r = repo();
  const before = [projectVersion(r.dir, A), projectVersion(r.dir, B)];
  r.change(`vault/projects/${A}/a.enc`);
  assert.notEqual(projectVersion(r.dir, A), before[0]);
  assert.equal(projectVersion(r.dir, B), before[1]);
});

test("the tracked projects are listed by folder id, one version each", () => {
  const r = repo();
  assert.deepEqual(trackedProjects(r.dir), [A, B]);
  assert.deepEqual(projectVersions(r.dir), [
    projectVersion(r.dir, A),
    projectVersion(r.dir, B),
  ]);
  assert.notEqual(projectVersion(r.dir, A), projectVersion(r.dir, B));
});

test("a project that is not tracked, or not named by an id, is refused", () => {
  const r = repo();
  assert.throws(
    () => projectVersion(r.dir, "0000000000000000"),
    /the project is not tracked/,
  );
  assert.throws(() => projectVersion(r.dir, "../x"), /16 hex characters/);
});

for (const path of [
  "vault/gates/deck/e.enc",
  "public/assets/hero/h.png",
  ".github/workflows/lint-and-build.yml",
  "README.md",
]) {
  test(`version ignores ${path}`, () => {
    const r = repo();
    const before = projectVersion(r.dir, A);
    r.change(path);
    assert.equal(projectVersion(r.dir, A), before);
  });
}

test("version is 12 hex characters and stable across calls", () => {
  const r = repo();
  const v = projectVersion(r.dir, A);
  assert.match(v, /^[0-9a-f]{12}$/);
  assert.equal(projectVersion(r.dir, A), v);
});

test("a repo with no projects is refused", () => {
  const r = repo();
  execFileSync("git", ["rm", "-rq", "vault/projects"], { cwd: r.dir });
  execFileSync(
    "git",
    ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"],
    { cwd: r.dir },
  );
  assert.throws(() => projectVersions(r.dir), /no projects are tracked/);
});

test("the deck gate deploy runs on a change to every version input", () => {
  const workflow = readFileSync(
    new URL("../../.github/workflows/deploy-worker.yml", import.meta.url),
    "utf8",
  );
  const paths = [...workflow.matchAll(/^\s+- "([^"]+)"$/gm)].map((m) =>
    m[1].replace(/\/\*\*$/, ""),
  );
  for (const input of [...versionInputs(), "vault/projects"]) {
    const covered = paths.some((p) => input === p || input.startsWith(`${p}/`));
    assert.ok(covered, `${input} is not a deploy-worker.yml trigger path`);
  }
});
