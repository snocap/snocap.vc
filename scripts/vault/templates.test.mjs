import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTemplates, scanTemplate } from "./templates.mjs";

const scan = (src) => scanTemplate("decks/demo/slides/a.jsx", src);

test("a layout-only template passes and reports the keys it uses", () => {
  const r = scan(`
    export function S() {
      const rows = data("t.rows");
      return (
        <Frame label={t("s01.label")} style={{ width: "100%", padding: 24 }}>
          <h1><T k="s01.title" b={<strong />} /></h1>
          <img src={img("s01.photo")} alt="" />
          {rows.map((r) => <span key={r[0]}>{r[1]}</span>)}
        </Frame>
      );
    }`);
  assert.deepEqual(r.problems, []);
  assert.deepEqual([...r.used.strings].sort(), ["s01.label", "s01.title"]);
  assert.deepEqual([...r.used.images], ["s01.photo"]);
  assert.deepEqual([...r.used.data], ["t.rows"]);
});

test("planted literal text, figures and image paths are caught by line", () => {
  const r = scan(`const a = <p>
Hello</p>;
const b = <p>{"words"}</p>;
const c = <img alt="caption" src="/assets/x.jpg" />;
const d = { amount: "$4" };
const e = <p>{42}</p>;`);
  assert.deepEqual(r.problems, [
    "decks/demo/slides/a.jsx:1: literal text in a template",
    "decks/demo/slides/a.jsx:3: literal text in a template",
    "decks/demo/slides/a.jsx:4: literal alt in a template",
    "decks/demo/slides/a.jsx:4: image path in a template; use img()",
    "decks/demo/slides/a.jsx:5: figure in a template; use data()",
    "decks/demo/slides/a.jsx:6: literal text in a template",
  ]);
});

test("catalog keys must be literals", () => {
  const r = scan("const a = (i) => <T k={`s.${i}`} />; const b = (i) => t(i);");
  assert.deepEqual(r.problems, [
    "decks/demo/slides/a.jsx:1: <T> needs a literal k",
    "decks/demo/slides/a.jsx:1: t() needs a literal key",
  ]);
});

test("used keys missing from a catalog and unused catalog keys are reported", () => {
  const files = new Map([
    ["decks/demo/slides/a.jsx", `const a = <p><T k="used" />{img("pic")}</p>;`],
    ["decks/shared/frame.jsx", `const f = () => t("shared.label");`],
    ["decks/engine/index.mjs", `const x = "not a template, Hello $4";`],
  ]);
  const catalogs = { demo: { strings: { en: ["used", "shared.label", "stale"], fr: ["used"] }, images: ["pic", "old"] } };
  assert.deepEqual(checkTemplates(files, catalogs), [
    "demo/en: string key stale is unused",
    "demo/fr: string key shared.label is used but missing",
    "demo: image key old is unused",
  ]);
});

test("a deck whose templates use keys needs a catalog in the vault", () => {
  const files = new Map([["decks/demo/slides/a.jsx", `const a = <T k="x" />;`]]);
  assert.deepEqual(checkTemplates(files, {}), ["decks/demo: no string catalog in the vault"]);
});

test("percentages and prose in props, arrays and objects are reported", () => {
  const r = scan(
    [
      'const a = <Col rows={[[t("k"), "7%"]]} />;',
      "const b = <Col subtitle={`Some words: ${q()}`} />;",
      'const c = { label: "Two words" };',
      'const d = <a aria-label={`${n} on Site`} />;',
      'const e = ["Capitalised"];',
    ].join("\n"),
  );
  assert.deepEqual(r.problems, [
    "decks/demo/slides/a.jsx:1: figure in a prop",
    "decks/demo/slides/a.jsx:2: literal text in a prop",
    "decks/demo/slides/a.jsx:3: literal text in a value",
    "decks/demo/slides/a.jsx:4: literal text in a prop",
    "decks/demo/slides/a.jsx:5: literal text in a value",
  ]);
});

test("styling values, destructuring defaults and lookups are not copy", () => {
  const r = scan(
    [
      'const a = <div style={{ width: "100%", background: "linear-gradient(0deg, red 0%, blue 100%)" }} />;',
      'const b = <Col side="left" chipColor="transparent" className="Big box" />;',
      'const L = ({ maxW = "100%" }) => <Col title={t("k", { q: "x" })} />;',
      'const s = { fontFamily: "Some Font, serif", flex: "0 0 calc(33% - 16px)" };',
    ].join("\n"),
  );
  assert.deepEqual(r.problems, []);
});
