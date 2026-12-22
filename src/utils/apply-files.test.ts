import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyDeckError,
  BAD_LINK_MESSAGE,
  MAX_APPLY_FILES,
  NO_DECK_MESSAGE,
} from "./apply-files.ts";

test("no file and no link asks for the deck or a link to it", () => {
  assert.equal(applyDeckError(0, ""), NO_DECK_MESSAGE);
  assert.equal(applyDeckError(0, "   "), NO_DECK_MESSAGE);
  assert.equal(
    NO_DECK_MESSAGE,
    "Please attach your pitch deck or paste a link to it.",
  );
});

test("a file alone is enough", () => {
  assert.equal(applyDeckError(1, ""), null);
  assert.equal(applyDeckError(MAX_APPLY_FILES, ""), null);
});

test("a link alone goes to the server, which decides if it is recognized", () => {
  assert.equal(applyDeckError(0, "https://docsend.com/view/abc"), null);
});

test("a link that is not a web address is refused", () => {
  assert.equal(applyDeckError(0, "docsend.com/view/abc"), BAD_LINK_MESSAGE);
  assert.equal(applyDeckError(2, "my deck"), BAD_LINK_MESSAGE);
});

test("more than five files is refused", () => {
  assert.equal(
    applyDeckError(MAX_APPLY_FILES + 1, ""),
    "You can upload up to 5 files.",
  );
});
