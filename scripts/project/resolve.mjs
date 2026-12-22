// Maps a request path to a file in a Worker's static assets, from that
// Worker's route table. The Worker and the local preview both use this, so a
// URL behaves the same in both. With `html_handling = "none"` the assets
// binding answers exact file paths only: a folder URL `x/` is served from
// `x/index.html`, and `x` is redirected to `x/` when the table lists the
// folder.

/**
 * @typedef {{ output: string, pdf?: string, ownPdf?: boolean, folders?: string[], version?: string }} RouteEntry
 * @typedef {{ kind: "redirect", location: string }
 *   | { kind: "asset", path: string }
 *   | { kind: "not-found" }} Route
 */

/**
 * Decodes the path once and refuses anything that could reach outside the
 * output or name the same file two ways: backslashes, `..`, repeated slashes,
 * an encoded slash, and encoding left over after the one decode.
 * @param {string} pathname
 * @returns {string | null}
 */
export function normalizePath(pathname) {
  if (/%2f/i.test(pathname)) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (
    decoded.includes("\\") ||
    decoded.includes("\0") ||
    decoded.includes("..") ||
    decoded.includes("//") ||
    decoded.includes("%")
  )
    return null;
  return decoded;
}

/**
 * The PDF file a project's output holds for its manifest `pdf`: that very
 * file when the project ships it, else the one generated for it.
 * @param {RouteEntry} entry
 */
export const pdfAsset = ({ output, pdf, ownPdf }) =>
  ownPdf ? pdf : `/${output}/${output.split("/").pop()}.pdf`;

/**
 * Routing for one route table.
 * @param {RouteEntry[]} table
 */
export function projectRoutes(table) {
  /** @type {Map<string, string>} */
  const redirects = new Map();
  /** @type {Map<string, string>} */
  const pdfs = new Map();
  for (const entry of table) {
    const { output, pdf, folders = [] } = entry;
    for (const dir of [output, ...folders.map((f) => `${output}/${f}`)])
      redirects.set(`/${dir}`, `/${dir}/`);
    if (pdf) pdfs.set(pdf, pdfAsset(entry));
  }

  /**
   * True for every path a project in the table owns.
   * @param {string} pathname
   */
  function owns(pathname) {
    return table.some(
      ({ output, pdf }) =>
        pathname === `/${output}` ||
        pathname.startsWith(`/${output}/`) ||
        pathname === pdf,
    );
  }

  /**
   * Resolves a path to a redirect, an asset or a 404; a missing asset is the
   * caller's 404.
   * @param {string} pathname
   * @param {string} search
   * @returns {Route}
   */
  function resolve(pathname, search) {
    const redirect = redirects.get(pathname);
    if (redirect) return { kind: "redirect", location: `${redirect}${search}` };
    const path = normalizePath(pathname);
    if (path === null || !owns(path)) return { kind: "not-found" };
    const pdf = pdfs.get(path);
    if (pdf) return { kind: "asset", path: pdf };
    return {
      kind: "asset",
      path: path.endsWith("/") ? `${path}index.html` : path,
    };
  }

  /**
   * The version of the project that owns a path: its PDF, else the longest
   * output it falls under, so a project nested in another wins its paths.
   * Undefined for a path no project owns or one without a version.
   * @param {string} pathname
   * @returns {string | undefined}
   */
  function versionFor(pathname) {
    const pdfOwner = table.find(({ pdf }) => pdf === pathname);
    if (pdfOwner) return pdfOwner.version;
    let best;
    for (const entry of table) {
      const { output } = entry;
      const under =
        pathname === `/${output}` || pathname.startsWith(`/${output}/`);
      if (under && (!best || output.length > best.output.length)) best = entry;
    }
    return best?.version;
  }

  return { owns, resolve, versionFor };
}
