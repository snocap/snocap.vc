// Deck engine: the only way templates reach copy, figures and images.
//
//   <T k="s06.callout" quarter={q} b={<strong />} />   rich text
//   t("s05.badge", { n })                               plain string (props, titles, labels)
//   img("case.a.photo1")                                image URL for the build locale
//   data("fund1.rows")                                  numbers and tables
//
// The build loads one deck's content with loadDeck() before rendering. Every
// lookup fails hard on a missing key, so a broken catalog never ships.
import { cloneElement, createElement, Fragment, isValidElement } from "react";
import {
  CatalogError,
  formatNodes,
  formatText,
  parseMessage,
} from "./message.mjs";

export { CatalogError };

export const FALLBACK_LOCALE = "en";

/** Tags every message may use without the template passing them. */
const BUILTIN_TAGS = { br: () => createElement("br") };

/**
 * Builds a catalog over one deck's content:
 *   { deck, locale, strings: {key: message}, data: {key: value}, images: {key: {locale: url}} }
 */
export function createCatalog({
  deck,
  locale,
  strings = {},
  data: values = {},
  images = {},
}) {
  const id = (key) => `${deck}/${locale}/${key}`;
  const message = (key) => {
    if (typeof key !== "string" || !Object.hasOwn(strings, key))
      throw new CatalogError(`missing string ${id(key)}`);
    return strings[key];
  };

  function t(key, vars = {}) {
    return formatText(message(key), vars, id(key));
  }

  function T({ k, ...props }) {
    const nodes = parseMessage(message(k), id(k));
    let n = 0;
    const renderTag = (tag, children) => {
      const key = `${tag}.${n++}`;
      if (Object.hasOwn(props, tag) && isValidElement(props[tag])) {
        return cloneElement(
          props[tag],
          { key },
          ...(children.length ? children : []),
        );
      }
      if (Object.hasOwn(BUILTIN_TAGS, tag) && children.length === 0) {
        return cloneElement(BUILTIN_TAGS[tag](), { key });
      }
      throw new CatalogError(`${id(k)}: unknown tag <${tag}>`);
    };
    const vars = Object.fromEntries(
      Object.entries(props).filter(([, v]) => !isValidElement(v)),
    );
    return createElement(
      Fragment,
      null,
      ...formatNodes(nodes, vars, renderTag, id(k)),
    );
  }

  function img(key) {
    const byLocale = Object.hasOwn(images, key) ? images[key] : undefined;
    const url = byLocale?.[locale] ?? byLocale?.[FALLBACK_LOCALE];
    if (!url) throw new CatalogError(`missing image ${id(key)}`);
    return url;
  }

  function data(key) {
    if (!Object.hasOwn(values, key))
      throw new CatalogError(`missing data ${id(key)}`);
    return values[key];
  }

  return { deck, locale, T, t, img, data };
}

let current = null;

/** Makes `content` the catalog the exported helpers read. */
export function loadDeck(content) {
  current = createCatalog(content);
  return current;
}

function active() {
  if (!current) throw new CatalogError("no deck loaded");
  return current;
}

export const T = (props) => active().T(props);
export const t = (key, vars) => active().t(key, vars);
export const img = (key) => active().img(key);
export const data = (key) => active().data(key);
