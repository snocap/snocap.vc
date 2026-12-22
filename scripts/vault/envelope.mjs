// Content vault envelope: AES-256-GCM with a key-derived IV, so unchanged
// plaintext re-encrypts to identical bytes.
//
//   envelope = 0x01 | kid(4) | iv(12) | ciphertext | tag(16)
//   kid      = SHA-256("kid" | key)[0..4]
//   subkeys  = HKDF-SHA256(key, info = "enc" | "iv" | "name")
//   body     = uint32be length | plaintext | zero padding
//   aad      = "snocap.vc/v1\0" + id
//   iv       = HMAC-SHA256(iv subkey, uint32be len(aad) | aad | body)[0..12]
//   GCM AAD  = 0x01 | kid | aad
//
// Errors name the id, never the content.
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
} from "node:crypto";

export const VERSION = 0x01;
export const KEY_PREFIX = "sck1_";
export const STRING_PAD = 64;
export const FILE_PAD = 4096;
const AAD_PREFIX = "snocap.vc/v1\0";
const HEADER = 1 + 4 + 12;
const TAG = 16;

export class VaultError extends Error {}

/** Parses an `sck1_` key into its 32 raw bytes, or throws. */
export function parseKey(text) {
  const value = typeof text === "string" ? text.trim() : "";
  if (!value.startsWith(KEY_PREFIX)) {
    throw new VaultError("malformed key: expected the sck1_ prefix");
  }
  const body = value.slice(KEY_PREFIX.length);
  if (!/^[A-Za-z0-9_-]{43}$/.test(body)) {
    throw new VaultError("malformed key: expected 32 bytes of base64url");
  }
  const raw = Buffer.from(body, "base64url");
  if (raw.length !== 32) {
    throw new VaultError("malformed key: expected 32 bytes of base64url");
  }
  return raw;
}

export function generateKey() {
  return KEY_PREFIX + randomBytes(32).toString("base64url");
}

/** Derives everything the envelope needs from one parsed key. */
export function deriveKey(raw) {
  const sub = (info) => Buffer.from(hkdfSync("sha256", raw, Buffer.alloc(0), info, 32));
  return {
    kid: createHash("sha256").update("kid").update(raw).digest().subarray(0, 4),
    enc: sub("enc"),
    iv: sub("iv"),
    name: sub("name"),
  };
}

export function keyId(derived) {
  return derived.kid.toString("hex");
}

function aadFor(id) {
  if (typeof id !== "string" || id.length === 0) {
    throw new VaultError("envelope id must be a non-empty string");
  }
  return Buffer.from(AAD_PREFIX + id, "utf8");
}

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function pad(plaintext, block) {
  const used = 4 + plaintext.length;
  const total = Math.ceil(used / block) * block || block;
  return Buffer.concat([u32(plaintext.length), plaintext, Buffer.alloc(total - used)]);
}

function unpad(body, id) {
  if (body.length < 4) throw new VaultError(`corrupt envelope: ${id}`);
  const n = body.readUInt32BE(0);
  if (n > body.length - 4) throw new VaultError(`corrupt envelope: ${id}`);
  return body.subarray(4, 4 + n);
}

/** Encrypts `plaintext` (Buffer) for `id`, padded to `block` bytes. */
export function seal(derived, id, plaintext, block) {
  const aad = aadFor(id);
  const body = pad(plaintext, block);
  const iv = createHmac("sha256", derived.iv)
    .update(u32(aad.length))
    .update(aad)
    .update(body)
    .digest()
    .subarray(0, 12);
  const head = Buffer.concat([Buffer.from([VERSION]), derived.kid]);
  const cipher = createCipheriv("aes-256-gcm", derived.enc, iv);
  cipher.setAAD(Buffer.concat([head, aad]));
  const ct = Buffer.concat([cipher.update(body), cipher.final()]);
  return Buffer.concat([head, iv, ct, cipher.getAuthTag()]);
}

/** Returns the envelope's kid (hex) without a key, or throws. */
export function readHeader(envelope, id = "envelope") {
  if (!Buffer.isBuffer(envelope) || envelope.length < HEADER + TAG + 4) {
    throw new VaultError(`not a vault envelope: ${id}`);
  }
  if (envelope[0] !== VERSION) {
    throw new VaultError(`unsupported envelope version: ${id}`);
  }
  return envelope.subarray(1, 5).toString("hex");
}

/** Decrypts an envelope for `id`; throws naming the id on any failure. */
export function open(derived, id, envelope) {
  const kid = readHeader(envelope, id);
  if (kid !== keyId(derived)) {
    throw new VaultError(`envelope ${id} was sealed with key ${kid}, not ${keyId(derived)}`);
  }
  const aad = aadFor(id);
  const head = envelope.subarray(0, 5);
  const iv = envelope.subarray(5, HEADER);
  const ct = envelope.subarray(HEADER, envelope.length - TAG);
  const tag = envelope.subarray(envelope.length - TAG);
  const decipher = createDecipheriv("aes-256-gcm", derived.enc, iv);
  decipher.setAAD(Buffer.concat([head, aad]));
  decipher.setAuthTag(tag);
  let body;
  try {
    body = Buffer.concat([decipher.update(ct), decipher.final()]);
  } catch {
    throw new VaultError(`envelope ${id} failed authentication`);
  }
  return unpad(body, id);
}

export function sealString(derived, id, text) {
  return seal(derived, id, Buffer.from(text, "utf8"), STRING_PAD).toString("base64url");
}

export function openString(derived, id, encoded) {
  if (typeof encoded !== "string" || !/^[A-Za-z0-9_-]+$/.test(encoded)) {
    throw new VaultError(`not a vault string: ${id}`);
  }
  return open(derived, id, Buffer.from(encoded, "base64url")).toString("utf8");
}

/** The opaque file id for a logical path: HMAC(name subkey, path)[0..8] hex. */
export function fileId(derived, path) {
  return createHmac("sha256", derived.name).update(path, "utf8").digest().subarray(0, 8).toString("hex");
}

/** Seals a file; the plaintext starts with a JSON header line {path, mime}. */
export function sealFile(derived, path, mime, bytes) {
  const id = fileId(derived, path);
  const header = Buffer.from(JSON.stringify({ path, mime }) + "\n", "utf8");
  return { id, envelope: seal(derived, id, Buffer.concat([header, bytes]), FILE_PAD) };
}

export function openFile(derived, id, envelope) {
  const plain = open(derived, id, envelope);
  const nl = plain.indexOf(0x0a);
  if (nl < 0) throw new VaultError(`file envelope ${id} has no header`);
  let header;
  try {
    header = JSON.parse(plain.subarray(0, nl).toString("utf8"));
  } catch {
    throw new VaultError(`file envelope ${id} has a malformed header`);
  }
  if (typeof header.path !== "string" || typeof header.mime !== "string") {
    throw new VaultError(`file envelope ${id} has a malformed header`);
  }
  if (fileId(derived, header.path) !== id) {
    throw new VaultError(`file envelope ${id} does not match its path`);
  }
  return { path: header.path, mime: header.mime, bytes: plain.subarray(nl + 1) };
}
