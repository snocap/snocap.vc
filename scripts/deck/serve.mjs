#!/usr/bin/env node
// Local preview of built decks: serves .private/out/deck-gate at / and
// public/assets at /assets, the layout the gate Worker and Pages give together.
//   npm run deck -- serve [--port 8788]
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { OUT_DIR } from "./build.mjs";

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

/** Maps a URL path to a file under one of the two roots, or null. */
export function resolvePath(repo, urlPath) {
  let p;
  try {
    p = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (p.includes("\\") || p.includes("\0")) return null;
  if (p.endsWith("/")) p += "index.html";
  const [root, rel] = p.startsWith("/assets/")
    ? [join(repo, "public"), p]
    : [join(repo, OUT_DIR), p];
  const file = normalize(join(root, rel));
  if (!file.startsWith(root + sep)) return null;
  return existsSync(file) && statSync(file).isFile() ? file : null;
}

export function serve(repo, { port = 8788, host = "127.0.0.1" } = {}) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/deck") {
      res.writeHead(301, { Location: `/deck/${url.search}` }).end();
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
