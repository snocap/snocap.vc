#!/usr/bin/env node
// Deck commands. Output is counts only.
//   build <deck> [--locale en]   render .private/src into .private/out/deck-gate
//   serve [--port 8788]          preview .private/out with public/assets
//   version <deck>               print the deck input hash (X-Deck-Version)
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDeck } from "./build.mjs";
import { serve } from "./serve.mjs";
import { deckVersion } from "./version.mjs";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const [cmd, ...args] = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};

try {
  if (cmd === "build") {
    const deck = args.find(
      (a) => !a.startsWith("--") && a !== flag("--locale"),
    );
    if (!deck) throw new Error("usage: deck build <deck> [--locale <locale>]");
    const r = await buildDeck(repo, deck, { locale: flag("--locale", "en") });
    console.log(`deck: built ${r.slides} slide(s), ${r.images} image(s)`);
  } else if (cmd === "serve") {
    const port = Number(flag("--port", "8788"));
    await serve(repo, { port, host: flag("--host", "127.0.0.1") });
    console.log(`deck: serving on port ${port}`);
  } else if (cmd === "version") {
    if (!args[0]) throw new Error("usage: deck version <deck>");
    console.log(deckVersion(repo, args[0]));
  } else {
    throw new Error("usage: deck <build|serve|version> ...");
  }
} catch (e) {
  console.error(`deck: ${e.message}`);
  process.exit(1);
}
