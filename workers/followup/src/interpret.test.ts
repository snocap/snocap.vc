// Voice mode end to end through the Worker: the mic shown only with the
// suggest secret, a turn proxied to KB's interpret API with the CSRF token,
// the shared secret and the signed-in user as requester, KB's action held to
// the known set, and nothing ever written to Airtable.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import worker from "./index.ts";
import { AIRTABLE, INTERPRET_API } from "./config.ts";
import type { Env } from "./config.ts";
import { readAction } from "./interpret.ts";
import { newSession, sessionCookie } from "./session.ts";

const BASE_ENV: Env = {
  AIRTABLE_CLIENT_ID: "client-123",
  AIRTABLE_CLIENT_SECRET: "shh-secret",
  FOLLOWUP_SESSION_SECRET: "session-secret",
};
const ENV: Env = { ...BASE_ENV, FOLLOWUP_SUGGEST_SECRET: "kb-shared" };
const ROOT = "https://snocap.vc/fundraising/followup";
const CAMPAIGN = "recCampaignAAAAA1";

interface Seen {
  method: string;
  url: string;
  secret: string | null;
  body: string;
}

function useRemotes(kb: (call: Seen) => Response) {
  const seen: Seen[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const call: Seen = {
      method: init?.method ?? "GET",
      url: url.href,
      secret: new Headers(init?.headers).get("x-followup-secret"),
      body: init?.body ? String(init.body) : "",
    };
    seen.push(call);
    if (url.href.startsWith(INTERPRET_API)) return kb(call);
    const path = url.pathname.replace(/^\/v0/, "");
    if (path.startsWith(`/meta/bases/${AIRTABLE.base}/tables`)) {
      return Response.json({
        tables: [{ id: AIRTABLE.campaigns, fields: [] }],
      });
    }
    if (path === `/${AIRTABLE.base}/${AIRTABLE.campaigns}`) {
      return Response.json({
        records: [
          { id: CAMPAIGN, fields: { Campaign: "Alpha Family Office" } },
        ],
      });
    }
    return Response.json({ records: [] });
  }) as typeof fetch;
  return seen;
}

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

async function signedIn() {
  const session = newSession(
    {
      accessToken: "access-0",
      refreshToken: "refresh-0",
      accessExpiresAt: Date.now() + 3_600_000,
      refreshExpiresAt: Date.now() + 86_400_000,
    },
    { email: "jon@sno.llc", id: "usrJon" },
  );
  const cookie = (
    await sessionCookie(session, {
      clientId: "client-123",
      clientSecret: "shh-secret",
      sessionSecret: "session-secret",
    })
  ).split(";")[0];
  return { csrf: session.csrf, cookie };
}

function turn(cookie: string, body: Record<string, unknown>) {
  return new Request(`${ROOT}/interpret`, {
    method: "POST",
    headers: {
      Cookie: cookie,
      Origin: "https://snocap.vc",
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

const CARD = { name: "Alpha Family Office", contacts: [{ name: "Dana" }] };
const toKb = (seen: Seen[]) =>
  seen.filter((c) => c.url.startsWith(INTERPRET_API));

test("with the suggest secret the deck has the Voice toggle and the interpret path", async () => {
  useRemotes(() => Response.json({}));
  const { cookie } = await signedIn();
  const page = await (
    await worker.fetch(new Request(ROOT, { headers: { Cookie: cookie } }), ENV)
  ).text();
  assert.equal(page.match(/data-voice-toggle/g)?.length, 2); // the button and the script's selector
  assert.match(
    page,
    /data-interpret-path="\/fundraising\/followup\/interpret"/,
  );
  assert.match(page, /data-voice-panel/);
});

test("without the secret there is no Voice toggle and the route is a 404", async () => {
  const seen = useRemotes(() => Response.json({ say: "x" }));
  const { csrf, cookie } = await signedIn();
  const page = await (
    await worker.fetch(
      new Request(ROOT, { headers: { Cookie: cookie } }),
      BASE_ENV,
    )
  ).text();
  assert.doesNotMatch(page, /<button[^>]*data-voice-toggle/);
  const res = await worker.fetch(
    turn(cookie, { csrf, transcript: "hi", card: CARD }),
    BASE_ENV,
  );
  assert.equal(res.status, 404);
  assert.equal(toKb(seen).length, 0);
});

test("a turn is proxied with the shared secret and the signed-in user, never the csrf token", async () => {
  const seen = useRemotes(() =>
    Response.json({
      say: "You emailed her on November 3rd.",
      action: { type: "none" },
      ms: 1800,
    }),
  );
  const { csrf, cookie } = await signedIn();
  const res = await worker.fetch(
    turn(cookie, {
      csrf,
      transcript: "when did we last email her",
      draft: "",
      card: CARD,
      history: [{ role: "kb", text: "Alpha." }],
      requester: "someone-else@example.com",
    }),
    ENV,
  );
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    ok: true,
    say: "You emailed her on November 3rd.",
    action: { type: "none" },
    ms: 1800,
  });
  const [call] = toKb(seen);
  assert.equal(call.secret, "kb-shared");
  const sent = JSON.parse(call.body);
  // The requester is the session's, whatever the page claims.
  assert.equal(sent.requester, "jon@sno.llc");
  assert.equal(sent.csrf, undefined);
  assert.equal(sent.transcript, "when did we last email her");
  assert.deepEqual(sent.history, [{ role: "kb", text: "Alpha." }]);
  // A voice turn writes nothing to Airtable.
  assert.equal(
    seen.filter((c) => !c.url.startsWith(INTERPRET_API) && c.method !== "GET")
      .length,
    0,
  );
});

test("a turn with a bad CSRF token never reaches KB", async () => {
  const seen = useRemotes(() => Response.json({}));
  const { cookie } = await signedIn();
  const res = await worker.fetch(
    turn(cookie, { csrf: "forged", transcript: "post it", card: CARD }),
    ENV,
  );
  assert.equal(res.status, 403);
  assert.equal(toKb(seen).length, 0);
});

test("KB failing is a 502 that names it, and LinkedIn facts pass through", async () => {
  const { csrf, cookie } = await signedIn();
  useRemotes(() =>
    Response.json({ error: "model call timed out" }, { status: 502 }),
  );
  const failed = await worker.fetch(
    turn(cookie, { csrf, transcript: "hi", card: CARD }),
    ENV,
  );
  assert.equal(failed.status, 502);
  assert.match((await failed.json()).message, /timed out/);

  useRemotes(() =>
    Response.json({
      say: "LinkedIn shows Partner at Example Capital.",
      action: { type: "none" },
      linkedin: { contact: "Dana", found: true, title: "Partner" },
    }),
  );
  const body = await (
    await worker.fetch(
      turn(cookie, { csrf, transcript: "what's her title now", card: CARD }),
      ENV,
    )
  ).json();
  assert.deepEqual(body.linkedin, {
    contact: "Dana",
    found: true,
    title: "Partner",
  });
});

test("readAction keeps the known actions and their argument, anything else is none", () => {
  assert.deepEqual(readAction({ type: "set_draft", arg: "Hi" }), {
    type: "set_draft",
    arg: "Hi",
  });
  assert.deepEqual(readAction({ type: "next" }), { type: "next" });
  assert.deepEqual(readAction({ type: "delete_everything" }), { type: "none" });
  assert.deepEqual(readAction(null), { type: "none" });
});
