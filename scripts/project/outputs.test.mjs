import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { projectOutputs, walkOwn } from "./outputs.mjs";

const repo = mkdtempSync(join(tmpdir(), "outputs-"));
after(() => rmSync(repo, { recursive: true, force: true }));
const out = join(repo, ".private/out/w");
const put = (p) => {
  mkdirSync(join(out, p, ".."), { recursive: true });
  writeFileSync(join(out, p), "x");
};
mkdirSync(join(repo, ".private/out/routes"), { recursive: true });
writeFileSync(
  join(repo, ".private/out/routes/w.json"),
  JSON.stringify([
    { output: "a", pdf: "/a.pdf" },
    { output: "a/b", pdf: "/a/b/b.pdf" },
    { output: "c" },
  ]),
);

test("each project gets its own dir, PDF target and the projects nested in it", () => {
  const [a, b, c] = projectOutputs(repo, "w");
  assert.deepEqual(a, {
    dir: join(out, "a"),
    url: "/a/",
    pdf: join(out, "a/a.pdf"),
    pdfAlias: join(out, "a.pdf"),
    nested: [join(out, "a/b")],
  });
  assert.equal(b.pdf, join(out, "a/b/b.pdf"));
  assert.equal(b.pdfAlias, undefined);
  assert.deepEqual(b.nested, []);
  assert.equal(c.pdf, undefined);
});

test("a Worker with no route table has no projects", () => {
  assert.deepEqual(projectOutputs(repo, "none"), []);
});

test("walking a project leaves out the projects nested in it", () => {
  put("a/x.png");
  put("a/assets/y.png");
  put("a/b/z.png");
  const [a] = projectOutputs(repo, "w");
  assert.deepEqual(walkOwn(a.dir, /\.png$/, a.nested).sort(), [
    join(out, "a/assets/y.png"),
    join(out, "a/x.png"),
  ]);
});
