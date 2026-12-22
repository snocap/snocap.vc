import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  deriveKey,
  fileId,
  generateKey,
  parseKey,
} from "../vault/envelope.mjs";
import { BuildError, buildDeck, OUT_DIR, readManifest } from "./build.mjs";
import { renderPage } from "./page.mjs";
import { resolvePath } from "./serve.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function put(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

function fixture({ images = true, title = "deck.title" } = {}) {
  const repo = mkdtempSync(join(tmpdir(), "deck-test-"));
  dirs.push(repo);
  mkdirSync(join(repo, "decks"));
  symlinkSync(join(ROOT, "decks/engine"), join(repo, "decks/engine"));
  const key = generateKey();
  const env = { SITE_CONTENT_KEY: key };
  const derived = deriveKey(parseKey(key));
  put(
    repo,
    "decks/demo/deck.json",
    JSON.stringify({
      title,
      output: "demo",
      pdf: "/demo.pdf",
      slides: [{ module: "a.jsx", export: "One" }],
    }),
  );
  put(
    repo,
    "decks/demo/slides/a.jsx",
    `import { T, img } from "../../engine/index.mjs";\nexport function One() { return <section><T k="s01.1" /><img src={img("s01.img1")} /></section>; }\n`,
  );
  put(
    repo,
    ".private/src/decks/demo/strings.en.json",
    JSON.stringify({ "deck.title": "A & <B>", "s01.1": "Hello" }),
  );
  put(repo, ".private/src/decks/demo/pics/one.png", "png");
  put(
    repo,
    ".private/src/site/posthog.json",
    JSON.stringify({ key: "phc_test", decks: { demo: "demo-deck" } }),
  );
  const id = images
    ? fileId(derived, "decks/demo/pics/one.png")
    : "0000000000000000";
  put(
    repo,
    "decks/demo/images.json",
    JSON.stringify({ "s01.img1": { en: id } }),
  );
  for (const f of [
    "deck-stage.js",
    "pdf-export.js",
    "share-button.js",
    "deck-tracker.js",
    "deck.css",
  ])
    put(repo, `decks/shared/${f}`, "");
  return { repo, env, id };
}

test("builds a deck into the private output with opaque asset names", async () => {
  const { repo, env, id } = fixture();
  const r = await buildDeck(repo, "demo", { env });
  assert.deepEqual([r.slides, r.images], [1, 1]);
  const out = join(repo, OUT_DIR, "demo");
  assert.deepEqual(readdirSync(join(out, "assets")), [`${id}.png`]);
  const html = readFileSync(join(out, "index.html"), "utf8");
  assert.match(html, /<title>A &amp; &lt;B&gt;<\/title>/);
  assert.ok(existsSync(join(out, "deck.js")));
  assert.match(
    readFileSync(join(out, "deck.js"), "utf8"),
    new RegExp(`assets/${id}\\.png`),
  );
});

test("an image id with no unsealed file fails the build", async () => {
  const { repo, env } = fixture({ images: false });
  await assert.rejects(
    buildDeck(repo, "demo", { env }),
    (e) => e instanceof BuildError && /s01\.img1/.test(e.message),
  );
});

test("a title key missing from the catalog fails the build", async () => {
  const { repo, env } = fixture({ title: "deck.other" });
  await assert.rejects(
    buildDeck(repo, "demo", { env }),
    /missing string demo\/en\/deck\.other/,
  );
});

test("a malformed manifest is refused", () => {
  const { repo } = fixture();
  put(
    repo,
    "decks/demo/deck.json",
    JSON.stringify({ title: "deck.title", output: "../x", slides: [] }),
  );
  assert.throws(() => readManifest(repo, "demo"), BuildError);
});

test("the page loads the tracker after the stage and before the bundle", () => {
  const html = renderPage({
    title: "t",
    locale: "en",
    pdf: "/d.pdf",
    deckId: "demo-deck",
    posthogKey: "k</script>",
    scripts: ["deck-stage.js"],
  });
  const stage = html.indexOf("<deck-stage");
  const tracker = html.indexOf('src="deck-tracker.js"');
  const bundle = html.indexOf('src="deck.js"');
  assert.ok(stage < tracker && tracker < bundle);
  assert.ok(!html.includes("k</script>"));
});

test("the preview server maps paths inside its two roots only", () => {
  const { repo } = fixture();
  put(repo, `${OUT_DIR}/demo/index.html`, "x");
  put(repo, "public/assets/a.css", "x");
  assert.equal(
    resolvePath(repo, "/demo/"),
    join(repo, OUT_DIR, "demo/index.html"),
  );
  assert.equal(
    resolvePath(repo, "/assets/a.css"),
    join(repo, "public/assets/a.css"),
  );
  assert.equal(resolvePath(repo, "/../../etc/passwd"), null);
  assert.equal(resolvePath(repo, "/demo/%2e%2e/%2e%2e/x"), null);
  assert.equal(resolvePath(repo, "/demo\\index.html"), null);
});

test("the analytics id comes from the unsealed site settings, and its absence fails the build", async () => {
  const { repo, env } = fixture();
  const { out } = await buildDeck(repo, "demo", { env });
  assert.match(
    readFileSync(join(out, "index.html"), "utf8"),
    /data-deck-id="demo-deck"/,
  );
  put(
    repo,
    ".private/src/site/posthog.json",
    JSON.stringify({ key: "phc_test" }),
  );
  await assert.rejects(buildDeck(repo, "demo", { env }), /analytics id/);
});
