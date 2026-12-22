import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = new URL("./quiet.sh", import.meta.url).pathname;

function run(...command) {
  const temp = mkdtempSync(join(tmpdir(), "quiet-"));
  const r = spawnSync("bash", [script, "step", ...command], {
    env: { ...process.env, RUNNER_TEMP: temp },
    encoding: "utf8",
  });
  return { ...r, log: readFileSync(join(temp, "step.log"), "utf8") };
}

test("prints only the exit status and keeps the output in the log", () => {
  const r = run("sh", "-c", "echo out-line; echo err-line >&2");
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "step: exit 0\n");
  assert.equal(r.stderr, "");
  assert.match(r.log, /out-line/);
  assert.match(r.log, /err-line/);
});

test("passes the step's exit status through", () => {
  const r = run("sh", "-c", "echo boom; exit 3");
  assert.equal(r.status, 3);
  assert.equal(r.stdout, "step: exit 3\n");
});
