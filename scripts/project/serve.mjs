#!/usr/bin/env node
// Local preview of built projects: serves every Worker's output under
// .private/out at / and public/assets at /assets, the layout the Workers and
// Pages give together.
//   npm run project -- serve [<name>] [--port 8788]
import {
  createReadStream,
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { OUT_ROOT, ROUTES_DIR } from "./build.mjs";
import { normalizePath, projectRoutes } from "./resolve.mjs";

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
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

/** Each Worker's static assets folder and its routing, from .private/out/routes. */
function workers(repo) {
  const dir = join(repo, ROUTES_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({
      root: join(repo, OUT_ROOT, f.slice(0, -".json".length)),
      routes: projectRoutes(JSON.parse(readFileSync(join(dir, f), "utf8"))),
    }));
}

const isFile = (file) => existsSync(file) && statSync(file).isFile();

/**
 * Resolves a URL path the way the Workers and Pages do together: public/assets
 * at /assets, everything else through a Worker's route table. Returns a
 * redirect, a file, or null for a 404.
 */
export function resolveRequest(repo, urlPath, search = "") {
  if (urlPath.startsWith("/assets/")) {
    const path = normalizePath(urlPath);
    const root = join(repo, "public");
    const file = path && normalize(join(root, path));
    return file && file.startsWith(root + sep) && isFile(file)
      ? { file }
      : null;
  }
  for (const { root, routes } of workers(repo)) {
    if (!routes.owns(urlPath)) continue;
    const route = routes.resolve(urlPath, search);
    if (route.kind === "redirect") return { redirect: route.location };
    if (route.kind === "not-found") return null;
    const file = join(root, route.path);
    return isFile(file) ? { file } : null;
  }
  return null;
}

/** Maps a URL path to the file it serves, or null. */
export function resolvePath(repo, urlPath) {
  return resolveRequest(repo, urlPath)?.file ?? null;
}

export function serve(repo, { port = 8788, host = "127.0.0.1" } = {}) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const hit = resolveRequest(repo, url.pathname, url.search);
    if (hit?.redirect) {
      res.writeHead(301, { Location: hit.redirect }).end();
      return;
    }
    if (!hit) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type":
        TYPES[extname(hit.file).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    createReadStream(hit.file).pipe(res);
  });
  return new Promise((ok) => server.listen(port, host, () => ok(server)));
}
