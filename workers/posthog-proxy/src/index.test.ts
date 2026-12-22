// The proxy maps /track/<path> onto one of two fixed PostHog hosts and passes
// the upstream response back with first-party headers. These tests drive the
// worker's `fetch` against a fetch stub that records what was requested.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import worker, { upstreamUrl } from "./index.ts";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

type Seen = { url: string; init: RequestInit | undefined };

function stubUpstream(response: () => Response): Seen[] {
  const seen: Seen[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(input), init });
    return response();
  }) as typeof fetch;
  return seen;
}

function json(body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json", ...headers },
  });
}

test("builds upstream url on the ingestion host", () => {
  assert.equal(
    upstreamUrl("/track/e/", "?ip=1&ver=1.2")?.toString(),
    "https://us.i.posthog.com/e/?ip=1&ver=1.2",
  );
  assert.equal(
    upstreamUrl("/track/i/v0/e/", "")?.toString(),
    "https://us.i.posthog.com/i/v0/e/",
  );
  for (const path of ["/batch/", "/decide/", "/flags/", "/s/", "/capture/"]) {
    assert.equal(
      upstreamUrl(`/track${path}`, "")?.origin,
      "https://us.i.posthog.com",
      path,
    );
  }
});

test("builds upstream url on the assets host", () => {
  assert.equal(
    upstreamUrl("/track/static/array.js", "")?.toString(),
    "https://us-assets.i.posthog.com/static/array.js",
  );
  assert.equal(
    upstreamUrl("/track/array/phc_abc/config.js", "")?.toString(),
    "https://us-assets.i.posthog.com/array/phc_abc/config.js",
  );
});

test("returns no upstream for paths outside the known set", () => {
  for (const path of [
    "/track/",
    "/track/other",
    "/track/admin/",
    "/track/api/projects/",
    "/track/staticx/a.js",
    "/track/e/x/../../admin",
    "/notrack/e/",
  ]) {
    assert.equal(upstreamUrl(path, ""), null, path);
  }
});

test("returns no upstream for unusual separators", () => {
  for (const path of [
    "/track//e/",
    "/track/e//",
    "/track/%2Fe/",
    "/track/e%2f",
    "/track/%5ce/",
    "/track/e\\x",
    "/track/%2e%2e/e/",
    "/track/%E0%A4%A",
  ]) {
    assert.equal(upstreamUrl(path, ""), null, path);
  }
});

test("forwards a capture request and strips cookies both ways", async () => {
  const seen = stubUpstream(() =>
    json({ status: 1 }, { "set-cookie": "a=b; Path=/" }),
  );
  const res = await worker.fetch(
    new Request("https://snocap.vc/track/e/?ver=1", {
      method: "POST",
      body: "{}",
      headers: {
        "content-type": "application/json",
        cookie: "snocap_viewer=x",
        origin: "https://snocap.vc",
      },
    }),
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("set-cookie"), null);
  assert.equal(
    res.headers.get("access-control-allow-origin"),
    "https://snocap.vc",
  );
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "https://us.i.posthog.com/e/?ver=1");
  const sent = new Headers(seen[0].init?.headers);
  assert.equal(sent.get("cookie"), null);
  assert.equal(seen[0].init?.redirect, "manual");
});

test("answers 404 without an upstream call for an unknown path", async () => {
  const seen = stubUpstream(() => json({}));
  const res = await worker.fetch(
    new Request("https://snocap.vc/track/somewhere/else"),
  );
  assert.equal(res.status, 404);
  assert.equal(seen.length, 0);
});

test("does not pass an html response through", async () => {
  stubUpstream(
    () =>
      new Response("<html></html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
  );
  const res = await worker.fetch(
    new Request("https://snocap.vc/track/static/array.js"),
  );
  assert.equal(res.status, 502);
});

test("does not pass a redirect through", async () => {
  for (const status of [301, 302, 303, 307, 308]) {
    stubUpstream(
      () =>
        new Response(null, {
          status,
          headers: { location: "https://example.com/" },
        }),
    );
    const res = await worker.fetch(
      new Request("https://snocap.vc/track/flags/"),
    );
    assert.equal(res.status, 502, String(status));
    assert.equal(res.headers.get("location"), null);
  }
});

test("passes a 304 revalidation through without a body", async () => {
  const seen = stubUpstream(
    () =>
      new Response(null, {
        status: 304,
        headers: { etag: '"abc"', "set-cookie": "a=b" },
      }),
  );
  const res = await worker.fetch(
    new Request("https://snocap.vc/track/static/array.js", {
      headers: { "if-none-match": '"abc"' },
    }),
  );
  assert.equal(res.status, 304);
  assert.equal(res.headers.get("etag"), '"abc"');
  assert.equal(res.headers.get("set-cookie"), null);
  assert.equal(res.body, null);
  assert.equal(
    new Headers(seen[0].init?.headers).get("if-none-match"),
    '"abc"',
  );
});

test("passes a 204 through", async () => {
  stubUpstream(() => new Response(null, { status: 204 }));
  const res = await worker.fetch(
    new Request("https://snocap.vc/track/e/", { method: "POST", body: "x" }),
  );
  assert.equal(res.status, 204);
});

test("refuses methods the SDK does not use", async () => {
  const seen = stubUpstream(() => json({}));
  const res = await worker.fetch(
    new Request("https://snocap.vc/track/e/", { method: "DELETE" }),
  );
  assert.equal(res.status, 405);
  assert.equal(seen.length, 0);
});
