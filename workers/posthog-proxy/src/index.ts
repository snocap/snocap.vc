// First-party proxy for PostHog under snocap.vc/track/*. The upstream origin is
// always one of the two fixed PostHog hosts below; the request only supplies
// the path and query, and only for the paths posthog-js actually calls.
const POSTHOG_HOST = "https://us.i.posthog.com";
const POSTHOG_ASSETS = "https://us-assets.i.posthog.com";

const PREFIX = "/track";

// Served from the assets host: the SDK bundle and its lazy-loaded extensions
// (/static/*) and remote config (/array/<token>/config[.js]).
const ASSET_PATHS = ["/static", "/array"];

// Served from the ingestion host: event capture (/e, /i/v0/e, /batch,
// /capture, /track, /engage), flags (/decide, /flags), session recording (/s),
// and the public SDK endpoints posthog-js reads under /api.
const INGEST_PATHS = [
  "/e",
  "/i",
  "/batch",
  "/capture",
  "/track",
  "/engage",
  "/decide",
  "/flags",
  "/s",
  "/api/surveys",
  "/api/early_access_features",
  "/api/web_experiments",
];

const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "OPTIONS"]);

function underPrefix(path: string, prefixes: string[]): boolean {
  return prefixes.some((p) => path === p || path.startsWith(`${p}/`));
}

function decodeOnce(path: string): string | null {
  try {
    return decodeURIComponent(path);
  } catch {
    return null;
  }
}

/**
 * The upstream URL for a request path + query, or null when the path is not
 * one this proxy serves. `pathname` is the raw (still percent-encoded) path.
 */
export function upstreamUrl(pathname: string, search: string): URL | null {
  if (!pathname.startsWith(`${PREFIX}/`)) return null;
  const subpath = pathname.slice(PREFIX.length);

  const decoded = decodeOnce(subpath);
  if (decoded === null) return null;
  for (const form of [subpath, decoded]) {
    if (form.includes("\\") || form.includes("//")) return null;
    if (form.split("/").some((seg) => seg === "." || seg === "..")) return null;
  }
  if (/%2f|%5c/i.test(subpath)) return null;

  let origin: string;
  if (underPrefix(subpath, ASSET_PATHS)) origin = POSTHOG_ASSETS;
  else if (underPrefix(subpath, INGEST_PATHS)) origin = POSTHOG_HOST;
  else return null;

  const target = new URL(origin);
  target.pathname = subpath;
  target.search = search;
  return target.origin === origin ? target : null;
}

function notFound(): Response {
  return new Response("Not found", { status: 404 });
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (!url.pathname.startsWith(`${PREFIX}/`)) {
      return fetch(request);
    }

    const target = upstreamUrl(url.pathname, url.search);
    if (!target) return notFound();
    if (!ALLOWED_METHODS.has(request.method)) {
      return new Response("Method not allowed", { status: 405 });
    }

    const headers = new Headers(request.headers);
    headers.set("host", target.host);
    headers.delete("cookie");

    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const res = await fetch(target.toString(), {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: "manual",
    });

    if (res.status >= 300 && res.status < 400 && res.status !== 304) {
      return new Response("Bad gateway", { status: 502 });
    }
    const contentType = res.headers.get("content-type") ?? "";
    if (contentType.toLowerCase().includes("text/html")) {
      return new Response("Bad gateway", { status: 502 });
    }

    const responseHeaders = new Headers(res.headers);
    responseHeaders.delete("set-cookie");
    responseHeaders.set(
      "access-control-allow-origin",
      request.headers.get("origin") || "*",
    );
    responseHeaders.set("access-control-allow-methods", "GET, POST, OPTIONS");
    responseHeaders.set("access-control-allow-headers", "content-type");

    return new Response(res.status === 304 ? null : res.body, {
      status: res.status,
      headers: responseHeaders,
    });
  },
};
