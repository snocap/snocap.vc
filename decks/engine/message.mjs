// Catalog message format, independent of React.
//
//   text {var} <tag>nested</tag> <tag/>
//
// Tags are named, never HTML: the template decides which element each name
// renders as. A "<" that does not open or close a tag is literal text.
// Errors name the message id and the token, never the message text.

export class CatalogError extends Error {
  constructor(message) {
    super(message);
    this.name = "CatalogError";
  }
}

const TOKEN =
  /\{([A-Za-z_][A-Za-z0-9_]*)\}|<([a-z][a-z0-9]*)\s*\/>|<([a-z][a-z0-9]*)>|<\/([a-z][a-z0-9]*)>/g;

/**
 * Parses a message into nodes: strings, { var }, and { tag, children }.
 * Throws on unbalanced tags.
 */
export function parseMessage(source, id) {
  const root = { children: [] };
  const stack = [root];
  let last = 0;
  for (const m of source.matchAll(TOKEN)) {
    const top = stack[stack.length - 1];
    if (m.index > last) top.children.push(source.slice(last, m.index));
    last = m.index + m[0].length;
    const [, name, selfClosing, open, close] = m;
    if (name) top.children.push({ var: name });
    else if (selfClosing) top.children.push({ tag: selfClosing, children: [] });
    else if (open) {
      const node = { tag: open, children: [] };
      top.children.push(node);
      stack.push(node);
    } else {
      if (top === root || top.tag !== close)
        throw new CatalogError(`${id}: unexpected </${close}>`);
      stack.pop();
    }
  }
  if (stack.length > 1)
    throw new CatalogError(
      `${id}: <${stack[stack.length - 1].tag}> is not closed`,
    );
  if (last < source.length) root.children.push(source.slice(last));
  return root.children;
}

/**
 * Walks parsed nodes, substituting variables and handing each tag to
 * `renderTag(name, children)`. Returns a flat list of parts.
 */
export function formatNodes(nodes, vars, renderTag, id) {
  return nodes.map((node) => {
    if (typeof node === "string") return node;
    if (node.var) {
      if (!Object.hasOwn(vars, node.var) || vars[node.var] === undefined) {
        throw new CatalogError(`${id}: missing variable {${node.var}}`);
      }
      return vars[node.var];
    }
    return renderTag(node.tag, formatNodes(node.children, vars, renderTag, id));
  });
}

/** Formats a message to a plain string; any tag is an error. */
export function formatText(source, vars, id) {
  const parts = formatNodes(
    parseMessage(source, id),
    vars,
    (tag) => {
      throw new CatalogError(`${id}: <${tag}> is not allowed in plain text`);
    },
    id,
  );
  return parts.map(String).join("");
}
