import assert from "node:assert/strict";
import { test } from "node:test";
import {
  deriveKey,
  fileId,
  generateKey,
  openFile,
  openString,
  parseKey,
  readHeader,
  sealFile,
  sealString,
  VaultError,
} from "./envelope.mjs";

const key = () => deriveKey(parseKey(generateKey()));

test("a string round-trips", () => {
  const k = key();
  const sealed = sealString(k, "fixture/en/a.b", "Hello {name}");
  assert.equal(openString(k, "fixture/en/a.b", sealed), "Hello {name}");
});

test("re-sealing unchanged content gives identical bytes", () => {
  const k = key();
  assert.equal(sealString(k, "fixture/en/x", "same"), sealString(k, "fixture/en/x", "same"));
  assert.notEqual(sealString(k, "fixture/en/x", "same"), sealString(k, "fixture/en/x", "diff"));
});

test("short strings pad to the same length", () => {
  const k = key();
  assert.equal(sealString(k, "f/en/a", "a").length, sealString(k, "f/en/b", "a much longer value").length);
});

test("a value moved to another id is refused", () => {
  const k = key();
  const sealed = sealString(k, "fixture/en/one", "v");
  assert.throws(() => openString(k, "fixture/en/two", sealed), VaultError);
});

test("a different key is refused, naming the id only", () => {
  const sealed = sealString(key(), "fixture/en/one", "secret value");
  assert.throws(
    () => openString(key(), "fixture/en/one", sealed),
    (e) => e instanceof VaultError && e.message.includes("fixture/en/one") && !e.message.includes("secret value"),
  );
});

test("a tampered byte is refused", () => {
  const k = key();
  const buf = Buffer.from(sealString(k, "f/en/a", "value"), "base64url");
  buf[buf.length - 20] ^= 1;
  assert.throws(() => openString(k, "f/en/a", buf.toString("base64url")), VaultError);
});

test("malformed keys are refused", () => {
  for (const bad of ["", "sck1_", "sck2_" + "A".repeat(43), "sck1_" + "A".repeat(42), "sck1_" + "!".repeat(43)]) {
    assert.throws(() => parseKey(bad), VaultError);
  }
});

test("a file round-trips under its path-derived id", () => {
  const k = key();
  const bytes = Buffer.from([0, 1, 2, 255]);
  const { id, envelope } = sealFile(k, "images/a.jpg", "image/jpeg", bytes);
  assert.equal(id, fileId(k, "images/a.jpg"));
  assert.match(id, /^[0-9a-f]{16}$/);
  assert.equal((envelope.length - 17 - 16) % 4096, 0);
  const out = openFile(k, id, envelope);
  assert.deepEqual(out, { path: "images/a.jpg", mime: "image/jpeg", bytes });
});

test("the header is readable without a key", () => {
  const k = key();
  const { envelope } = sealFile(k, "p", "text/plain", Buffer.from("x"));
  assert.match(readHeader(envelope), /^[0-9a-f]{8}$/);
  assert.throws(() => readHeader(Buffer.from("plaintext file contents here")), VaultError);
});
