#!/usr/bin/env node
// Builds one deck from its public templates and its unsealed content:
//
//   npm run deck -- build <deck> [--locale en]
//
// Reads decks/<deck>/deck.json and the slide templates, injects the catalog
// from .private/src/decks/<deck>/ (strings.<locale>.json, data.json, images),
// and writes .private/out/deck-gate/<output>/. Needs SITE_CONTENT_KEY to map
// image ids to files. Output names are opaque; messages are counts only.
import { build as esbuild } from "esbuild";
import { fileURLToPath } from "node:url";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { extname, join, relative } from "node:path";
import { fileId } from "../vault/envelope.mjs";
import { PRIVATE_DIR, SRC_DIR } from "../vault/layout.mjs";
import { keyringFromEnv } from "../vault/vault.mjs";
import { renderPage } from "./page.mjs";

const TOOL_MODULES = fileURLToPath(
  new URL("../../node_modules", import.meta.url),
);

export const OUT_DIR = `${PRIVATE_DIR}/out/deck-gate`;
const SHARED_SCRIPTS = ["deck-stage.js", "pdf-export.js", "share-button.js"];

export class BuildError extends Error {}

function readJson(path, what) {
  if (!existsSync(path)) throw new BuildError(`missing ${what}`);
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new BuildError(`${what} is not valid JSON`);
  }
}

function walkFiles(dir, base = dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, base, out);
    else out.push(relative(base, p).split("\\").join("/"));
  }
  return out;
}

/** Reads decks/<deck>/deck.json and checks its shape. */
export function readManifest(repo, deck) {
  const m = readJson(
    join(repo, "decks", deck, "deck.json"),
    `decks/${deck}/deck.json`,
  );
  if (
    typeof m.title !== "string" ||
    !/^[a-z0-9][a-z0-9/-]*$/.test(m.output ?? "") ||
    !/^\/[a-z0-9][a-z0-9/-]*\.pdf$/.test(m.pdf ?? "") ||
    !Array.isArray(m.slides) ||
    m.slides.length === 0
  ) {
    throw new BuildError(
      `decks/${deck}/deck.json needs title, output, pdf and slides`,
    );
  }
  for (const s of m.slides) {
    if (
      !/^[a-z0-9-]+\.jsx$/.test(s.module ?? "") ||
      !/^[A-Za-z][A-Za-z0-9]*$/.test(s.export ?? "")
    ) {
      throw new BuildError(
        `decks/${deck}/deck.json has a malformed slide entry`,
      );
    }
  }
  return m;
}

/**
 * Resolves images.json ids to the unsealed files of the deck. Returns
 * { urls: {key: {locale: url}}, files: [[from, to]] }; every id must exist.
 */
export function resolveImages(repo, deck, derived) {
  const images = readJson(
    join(repo, "decks", deck, "images.json"),
    `decks/${deck}/images.json`,
  );
  const src = join(repo, SRC_DIR, "decks", deck);
  const byId = new Map();
  for (const rel of walkFiles(src))
    byId.set(fileId(derived, `decks/${deck}/${rel}`), rel);
  const urls = {};
  const files = new Map();
  for (const [key, locales] of Object.entries(images)) {
    urls[key] = {};
    for (const [locale, id] of Object.entries(locales)) {
      const rel = byId.get(id);
      if (!rel)
        throw new BuildError(
          `image ${deck}/${locale}/${key} names a missing file ${id}`,
        );
      const name = `assets/${id}${extname(rel).toLowerCase()}`;
      urls[key][locale] = name;
      files.set(name, join(src, rel));
    }
  }
  return { urls, files: [...files] };
}

function entrySource(repo, deck, manifest) {
  const slides = manifest.slides;
  const imports = slides.map(
    (s, i) =>
      `import { ${s.export} as S${i} } from "./decks/${deck}/slides/${s.module}";`,
  );
  return [
    `import { createElement, Fragment } from "react";`,
    `import { createRoot } from "react-dom/client";`,
    `import "deck-content";`,
    ...imports,
    `createRoot(document.getElementById("deck")).render(createElement(Fragment, null, ${slides.map((_, i) => `createElement(S${i})`).join(", ")}));`,
  ].join("\n");
}

/** Builds `deck` for `locale` into .private/out/deck-gate/<output>/. */
export async function buildDeck(
  repo,
  deck,
  { locale = "en", env = process.env } = {},
) {
  const ring = keyringFromEnv(env);
  const manifest = readManifest(repo, deck);
  const priv = join(repo, SRC_DIR, "decks", deck);
  const strings = readJson(
    join(priv, `strings.${locale}.json`),
    `strings for ${deck}/${locale}`,
  );
  const data = existsSync(join(priv, "data.json"))
    ? readJson(join(priv, "data.json"), `data for ${deck}`)
    : {};
  const site = readJson(
    join(repo, SRC_DIR, "site", "posthog.json"),
    "site settings",
  );
  if (!site.decks?.[deck])
    throw new BuildError(`missing analytics id for ${deck}`);
  const { urls, files } = resolveImages(repo, deck, ring.primary);
  const content = { deck, locale, strings, data, images: urls };

  const out = join(repo, OUT_DIR, manifest.output);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "assets"), { recursive: true });

  const result = await esbuild({
    stdin: {
      contents: entrySource(repo, deck, manifest),
      resolveDir: repo,
      loader: "js",
    },
    bundle: true,
    minify: true,
    sourcemap: false,
    legalComments: "none",
    format: "iife",
    nodePaths: [TOOL_MODULES],
    target: "es2020",
    jsx: "automatic",
    loader: { ".jsx": "jsx", ".mjs": "js" },
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "deck-content",
        setup(b) {
          b.onResolve({ filter: /^deck-content$/ }, () => ({
            path: "deck-content",
            namespace: "deck-content",
          }));
          b.onLoad({ filter: /.*/, namespace: "deck-content" }, () => ({
            contents: `import { loadDeck } from "./decks/engine/index.mjs";\nloadDeck(${JSON.stringify(content)});\n`,
            loader: "js",
            resolveDir: repo,
          }));
        },
      },
    ],
    write: false,
    logLevel: "silent",
  }).catch((e) => {
    throw new BuildError(
      `bundle failed with ${e.errors?.length ?? 1} error(s)`,
    );
  });
  writeFileSync(join(out, "deck.js"), result.outputFiles[0].contents);

  // Render a catalog lookup once to fail on a missing title before writing the page.
  if (!Object.hasOwn(strings, manifest.title))
    throw new BuildError(`missing string ${deck}/${locale}/${manifest.title}`);
  for (const f of [...SHARED_SCRIPTS, "deck-tracker.js", "deck.css"])
    copyFileSync(join(repo, "decks", "shared", f), join(out, f));
  writeFileSync(
    join(out, "index.html"),
    renderPage({
      title: strings[manifest.title],
      locale,
      pdf: manifest.pdf,
      deckId: site.decks[deck],
      posthogKey: site.key,
      scripts: SHARED_SCRIPTS,
    }),
  );
  for (const [name, from] of files) copyFileSync(from, join(out, name));
  return { slides: manifest.slides.length, images: files.length, out };
}
