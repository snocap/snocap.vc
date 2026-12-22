#!/usr/bin/env node
// Local preview of built projects: serves every Worker's output under
// .private/out at / and public/assets at /assets, the layout the Workers and
// Pages give together.
//   npm run project -- serve [<name>] [--port 8788]
import { createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { OUT_ROOT, ROUTES_DIR } from "./build.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/** Each Worker's static assets folder under .private/out. */
function workerRoots(repo) {
  const root = join(repo, OUT_ROOT);
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter(
      (e) => e.isDirectory() && join(root, e.name) !== join(repo, ROUTES_DIR),
    )
    .map((e) => join(root, e.name));
}

/** Maps a URL path to a file under public/assets or a Worker's output, or null. */
export function resolvePath(repo, urlPath) {
  let p;
  try {
    p = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (p.includes("\\") || p.includes("\0")) return null;
  if (p.endsWith("/")) p += "index.html";
  const roots = p.startsWith("/assets/")
    ? [join(repo, "public")]
    : workerRoots(repo);
  for (const root of roots) {
    const file = normalize(join(root, p));
    if (!file.startsWith(root + sep)) return null;
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}

export function serve(repo, { port = 8788, host = "127.0.0.1" } = {}) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (!url.pathname.endsWith("/") && resolvePath(repo, `${url.pathname}/`)) {
      res.writeHead(301, { Location: `${url.pathname}/${url.search}` }).end();
      return;
    }
    const file = resolvePath(repo, url.pathname);
    if (!file) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type":
        TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(port, host, () => ok(server)));
}
