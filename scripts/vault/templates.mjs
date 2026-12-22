// Keyless template checks for decks/: templates hold layout only, and every
// catalog key they use exists while none in the catalog goes unused.
// Problems name a file, line and key, never content.
import { parse } from "@babel/parser";

const TEMPLATE = /^decks\/(?:shared|[a-z0-9][a-z0-9-]*\/slides)\/.+\.(?:jsx|js|mjs)$/;
const IMAGE_PATH = /\.(?:png|jpe?g|gif|webp|avif|svg|pdf)(?:[?#]|$)|^\/?assets\//i;
const FIGURE = /\$\s*\d|\d\s*(?:[xX]|[KMB])(?![\w-])/;
// A percentage is a figure where copy can sit; elsewhere it is a CSS length.
const PERCENT = /\d\s*%/;
// Prose: two words, or one capitalised word. Layout values (`left`, `flex-start`) are neither.
const PROSE = /\p{L}{2,}[^\p{L}\n]*\s[^\p{L}\n]*\p{L}{2,}|^\s*\p{Lu}\p{Ll}+/u;
// Props and object keys that carry styling or wiring, never copy.
const STYLE_NAME = /^(?:style|className|class|id|key|ref|role|href|src|type|rel|target|side|variant|kind|tone|layout|align|fontFamily|font|transition|animation|transform|boxShadow|grid\w*|flex\w*|margin\w*|padding\w*|inset|top|left|right|bottom|max\w*|min\w*|position|display|overflow|opacity|zIndex|lineHeight|letterSpacing|textAlign|justify\w*|object\w*|filter|fill|stroke\w*|viewBox|d|points|background\w*|border\w*|\w*(?:Color|Bg|Border|Font|Family|Shadow|Style|Class|Align|Width|Height|Size|Gap))$/;
// Call arguments that are never copy: catalog lookups and module specifiers.
const NON_COPY_CALLS = new Set(["t", "img", "data", "require", "import"]);
const TEXT_ATTRS = new Set(["alt", "title", "aria-label", "placeholder", "label", "data-screen-label"]);
const LOOKUPS = { t: "strings", img: "images", data: "data" };

export function isTemplate(path) {
  return TEMPLATE.test(path);
}

/** The deck a template belongs to, or null for decks/shared. */
function deckOf(path) {
  const deck = path.split("/")[1];
  return deck === "shared" ? null : deck;
}

function walk(node, visit, ancestors = []) {
  if (!node || typeof node.type !== "string") return;
  visit(node, ancestors.at(-1) ?? null, ancestors);
  const next = [...ancestors, node];
  for (const [k, v] of Object.entries(node)) {
    if (k === "loc" || k === "start" || k === "end" || k === "extra" || k.endsWith("Comments")) continue;
    if (Array.isArray(v)) v.forEach((c) => walk(c, visit, next));
    else if (v && typeof v === "object") walk(v, visit, next);
  }
}

const nameOf = (key) => key?.name ?? key?.value ?? null;

/**
 * Where a string literal sits decides whether it can be copy: as a prop value,
 * an array element or an object value it can, unless a styling prop or key, a
 * catalog lookup or an import encloses it.
 */
function copyContext(node, ancestors) {
  let child = node;
  let inValue = false;
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const a = ancestors[i];
    // Destructuring defaults are parameters, not copy.
    if (a.type === "ObjectPattern" || a.type === "AssignmentPattern") return null;
    if (a.type === "JSXAttribute") return STYLE_NAME.test(nameOf(a.name)) ? null : "prop";
    if (a.type === "ObjectProperty") {
      if (a.key === child) return null;
      if (STYLE_NAME.test(nameOf(a.key) ?? "")) return null;
      inValue = true;
    }
    if (a.type === "ArrayExpression") inValue = true;
    if (a.type === "CallExpression" && a.callee.type === "Identifier" && NON_COPY_CALLS.has(a.callee.name)) return null;
    if (a.type === "CallExpression" || a.type === "ImportDeclaration" || a.type.startsWith("Export") || a.type === "BinaryExpression" || a.type === "SwitchCase") return null;
    if (a.type === "JSXElement" || a.type === "Program" || a.type.endsWith("Function") || a.type === "FunctionDeclaration" || a.type === "ArrowFunctionExpression" || a.type === "BlockStatement") break;
    child = a;
  }
  return inValue ? "value" : null;
}

function literalKey(node) {
  if (node?.type === "StringLiteral") return node.value;
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) return node.quasis[0].value.cooked;
  return null;
}

/**
 * Scans one template. Returns { problems, used: { strings, images, data } }.
 */
export function scanTemplate(path, source) {
  const problems = [];
  const used = { strings: new Set(), images: new Set(), data: new Set() };
  let ast;
  try {
    ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
  } catch (e) {
    return { problems: [`${path}: does not parse (line ${e.loc?.line ?? "?"})`], used };
  }
  const at = (node, what) => problems.push(`${path}:${node.loc.start.line}: ${what}`);
  walk(ast.program, (node, parent, ancestors) => {
    if (node.type === "JSXText" && /[\p{L}\p{N}]/u.test(node.value)) at(node, "literal text in a template");
    if (node.type === "JSXExpressionContainer" && parent?.type !== "JSXAttribute") {
      const e = node.expression;
      if (e.type === "NumericLiteral" || (literalKey(e) !== null && /[\p{L}\p{N}]/u.test(literalKey(e)))) {
        at(node, "literal text in a template");
      }
    }
    if (node.type === "JSXAttribute" && TEXT_ATTRS.has(node.name.name) && node.value?.type === "StringLiteral") {
      if (/[\p{L}\p{N}]/u.test(node.value.value)) at(node, `literal ${node.name.name} in a template`);
    }
    if (node.type === "StringLiteral" || node.type === "TemplateElement") {
      const text = node.type === "StringLiteral" ? node.value : node.value.cooked;
      if (IMAGE_PATH.test(text)) at(node, "image path in a template; use img()");
      else if (FIGURE.test(text)) at(node, "figure in a template; use data()");
      else {
        const where = copyContext(node, ancestors);
        if (where && PERCENT.test(text)) at(node, `figure in a ${where}`);
        else if (where && PROSE.test(text)) at(node, `literal text in a ${where}`);
      }
    }
    if (node.type === "JSXOpeningElement" && node.name.name === "T") {
      const k = node.attributes.find((a) => a.type === "JSXAttribute" && a.name.name === "k");
      const key = k?.value?.type === "StringLiteral" ? k.value.value : literalKey(k?.value?.expression);
      if (key === null || key === undefined) at(node, "<T> needs a literal k");
      else used.strings.add(key);
    }
    if (node.type === "CallExpression" && node.callee.type === "Identifier" && Object.hasOwn(LOOKUPS, node.callee.name)) {
      const key = literalKey(node.arguments[0]);
      if (key === null) at(node, `${node.callee.name}() needs a literal key`);
      else used[LOOKUPS[node.callee.name]].add(key);
    }
  });
  return { problems, used };
}

/**
 * Checks every template and compares the keys they use with each deck's
 * catalogs. `files` maps repo paths under decks/ to their source text;
 * `catalogs` maps deck -> { strings: {locale: keys[]}, images: keys[] | null }.
 */
export function checkTemplates(files, catalogs) {
  const problems = [];
  const shared = { strings: new Set(), images: new Set(), data: new Set() };
  const perDeck = new Map();
  for (const [path, source] of files) {
    const manifest = /^decks\/([a-z0-9][a-z0-9-]*)\/deck\.json$/.exec(path);
    if (manifest) {
      const into = perDeck.get(manifest[1]) ?? perDeck.set(manifest[1], { strings: new Set(), images: new Set(), data: new Set() }).get(manifest[1]);
      let title;
      try {
        title = JSON.parse(source).title;
      } catch {
        problems.push(`${path}: not valid JSON`);
      }
      if (typeof title === "string") into.strings.add(title);
      else if (title !== undefined || !problems.at(-1)?.startsWith(path)) problems.push(`${path}: needs a title key`);
      continue;
    }
    if (!isTemplate(path)) continue;
    const r = scanTemplate(path, source);
    problems.push(...r.problems);
    const deck = deckOf(path);
    const into = deck ? (perDeck.get(deck) ?? perDeck.set(deck, { strings: new Set(), images: new Set(), data: new Set() }).get(deck)) : shared;
    for (const kind of Object.keys(into)) r.used[kind].forEach((k) => into[kind].add(k));
  }
  for (const deck of new Set([...perDeck.keys(), ...Object.keys(catalogs)])) {
    const own = perDeck.get(deck) ?? { strings: new Set(), images: new Set() };
    const strings = new Set([...own.strings, ...shared.strings]);
    const images = new Set([...own.images, ...shared.images]);
    const cat = catalogs[deck] ?? { strings: {}, images: null };
    const locales = Object.keys(cat.strings);
    if (strings.size > 0 && locales.length === 0) problems.push(`decks/${deck}: no string catalog in the vault`);
    for (const locale of locales.sort()) compare(`${deck}/${locale}`, strings, cat.strings[locale], "string", problems);
    if (images.size > 0 || cat.images) compare(deck, images, cat.images ?? [], "image", problems);
  }
  return problems;
}

function compare(where, used, have, kind, problems) {
  const known = new Set(have);
  for (const k of [...used].sort()) if (!known.has(k)) problems.push(`${where}: ${kind} key ${k} is used but missing`);
  for (const k of [...known].sort()) if (!used.has(k)) problems.push(`${where}: ${kind} key ${k} is unused`);
}
