import assert from "node:assert/strict";
import { test } from "node:test";
import { applyFilesError, MAX_APPLY_FILES } from "./apply-files.ts";

test("an application with no files is refused with a deck prompt", () => {
  assert.equal(applyFilesError(0), "Please attach your pitch deck.");
});

test("one to five files can be submitted", () => {
  assert.equal(applyFilesError(1), null);
  assert.equal(applyFilesError(MAX_APPLY_FILES), null);
});

test("more than five files is refused", () => {
  assert.equal(
    applyFilesError(MAX_APPLY_FILES + 1),
    "You can upload up to 5 files.",
  );
});
