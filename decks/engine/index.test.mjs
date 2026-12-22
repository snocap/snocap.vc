import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CatalogError,
  createCatalog,
  loadDeck,
  t as activeT,
} from "./index.mjs";
import { parseMessage } from "./message.mjs";

const content = (strings, extra = {}) => ({
  deck: "demo",
  locale: "fr",
  strings,
  ...extra,
});
const render = (cat, props) => renderToStaticMarkup(h(cat.T, props));

test("T renders variables and named tags with the template's elements", () => {
  const cat = createCatalog(
    content({ a: "As of {when}, <b>half</b> moved.<br/>Next" }),
  );
  assert.equal(
    render(cat, { k: "a", when: "Q3", b: h("strong", { className: "x" }) }),
    'As of Q3, <strong class="x">half</strong> moved.<br/>Next',
  );
});

test("T nests tags and keeps literal angle brackets that are not tags", () => {
  const cat = createCatalog(content({ a: "<hl>under < 2 <b>items</b></hl>" }));
  assert.equal(
    render(cat, { k: "a", hl: h("em"), b: h("b") }),
    "<em>under &lt; 2 <b>items</b></em>",
  );
});

test("a translation may reorder tags", () => {
  const strings = { a: "<x>one</x> then <y>two</y>" };
  const reordered = { a: "<y>two</y> before <x>one</x>" };
  const props = { k: "a", x: h("i"), y: h("u") };
  assert.equal(
    render(createCatalog(content(strings)), props),
    "<i>one</i> then <u>two</u>",
  );
  assert.equal(
    render(createCatalog(content(reordered)), props),
    "<u>two</u> before <i>one</i>",
  );
});

test("a missing key fails, naming the key only", () => {
  const cat = createCatalog(content({}));
  assert.throws(() => render(cat, { k: "s01.title" }), {
    name: "CatalogError",
    message: "missing string demo/fr/s01.title",
  });
  assert.throws(() => cat.t("s01.title"), CatalogError);
});

test("an unknown tag fails, naming the key and tag only", () => {
  const cat = createCatalog(content({ a: "plain <q>quoted</q>" }));
  assert.throws(() => render(cat, { k: "a" }), {
    message: "demo/fr/a: unknown tag <q>",
  });
});

test("a missing variable fails, naming the key and variable only", () => {
  const cat = createCatalog(content({ a: "As of {when}" }));
  assert.throws(() => render(cat, { k: "a" }), {
    message: "demo/fr/a: missing variable {when}",
  });
  assert.throws(() => cat.t("a"), {
    message: "demo/fr/a: missing variable {when}",
  });
});

test("unbalanced tags fail", () => {
  assert.throws(() => parseMessage("<b>open", "id"), {
    message: "id: <b> is not closed",
  });
  assert.throws(() => parseMessage("close</b>", "id"), {
    message: "id: unexpected </b>",
  });
  assert.throws(() => parseMessage("<b>x</i>", "id"), {
    message: "id: unexpected </i>",
  });
});

test("t returns plain text and refuses tags", () => {
  const cat = createCatalog(content({ a: "{n} items", b: "<b>x</b>" }));
  assert.equal(cat.t("a", { n: 3 }), "3 items");
  assert.throws(() => cat.t("b"), {
    message: "demo/fr/b: <b> is not allowed in plain text",
  });
});

test("img falls back to the en image when the locale has none", () => {
  const cat = createCatalog(
    content(
      {},
      { images: { p: { en: "/a.jpg" }, q: { en: "/b.jpg", fr: "/b-fr.jpg" } } },
    ),
  );
  assert.equal(cat.img("p"), "/a.jpg");
  assert.equal(cat.img("q"), "/b-fr.jpg");
  assert.throws(() => cat.img("r"), { message: "missing image demo/fr/r" });
});

test("data returns values and fails on a missing key", () => {
  const cat = createCatalog(content({}, { data: { rows: [[1, 2]] } }));
  assert.deepEqual(cat.data("rows"), [[1, 2]]);
  assert.throws(() => cat.data("cols"), {
    message: "missing data demo/fr/cols",
  });
});

test("the exported helpers read the loaded deck", () => {
  loadDeck(content({ a: "loaded" }));
  assert.equal(activeT("a"), "loaded");
});
