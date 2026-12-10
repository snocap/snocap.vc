// Voice mode's model turn. The page handles next / previous / repeat / yes /
// no / stop itself; anything else it heard comes here. The Worker checks the
// session and CSRF token, then proxies to KB's interpret API with the shared
// secret (the same one as Make suggestion), naming the signed-in Airtable user
// as the requester. KB answers synchronously with what to say and one action
// for the page. Nothing here posts or writes to Airtable: a post is the page's
// own POST …/action, and only after Jon says yes to the read-back.

import { INTERPRET_API, ORIGIN } from "./config.ts";
import { csrfOk } from "./session.ts";
import type { Session } from "./session.ts";

/** What the page may be told to do. */
export const VOICE_ACTIONS = [
  "none",
  "next",
  "prev",
  "search",
  "open_history",
  "open_contact",
  "set_draft",
  "post",
] as const;

export interface VoiceAction {
  type: (typeof VOICE_ACTIONS)[number];
  arg?: string;
}

export type InterpretBody =
  | {
      ok: true;
      say: string;
      action: VoiceAction;
      linkedin?: Record<string, unknown>;
      ms?: number;
    }
  | { ok: false; message: string };

export interface InterpretOutcome {
  status: number;
  body: InterpretBody;
}

/** The most the page may send: a card's history is long, a turn is not. */
const MAX_BODY = 40_000;

const refused = (status: number, message: string): InterpretOutcome => ({
  status,
  body: { ok: false, message },
});

/** KB's reply, held to the actions the page knows; anything else is "none". */
export function readAction(value: unknown): VoiceAction {
  const a = (value ?? {}) as { type?: unknown; arg?: unknown };
  const type = VOICE_ACTIONS.find((t) => t === a.type) ?? "none";
  return typeof a.arg === "string" && a.arg ? { type, arg: a.arg } : { type };
}

/** POST …/interpret (JSON with csrf): one voice turn. */
export async function interpretTurn(
  request: Request,
  session: Session,
  secret: string,
): Promise<InterpretOutcome> {
  const raw = await request.text();
  if (raw.length > MAX_BODY) return refused(413, "That turn was too long.");
  let turn: Record<string, unknown>;
  try {
    turn = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return refused(400, "Not a voice turn.");
  }
  if (!csrfOk(request, session, turn.csrf, ORIGIN)) {
    return refused(403, "This page is stale. Reload it and try again.");
  }
  if (!session.email) {
    return refused(
      400,
      "Your Airtable account shows no email, so KB cannot tell who asked.",
    );
  }
  const { csrf: _csrf, ...rest } = turn;
  let response: Response;
  try {
    response = await fetch(INTERPRET_API, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-followup-secret": secret,
      },
      body: JSON.stringify({ ...rest, requester: session.email }),
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "followup_interpret_failed",
        error: String(err),
      }),
    );
    return refused(502, "KB did not answer.");
  }
  const body = (await response.json().catch(() => null)) as {
    say?: unknown;
    action?: unknown;
    linkedin?: unknown;
    ms?: unknown;
    error?: unknown;
  } | null;
  if (!response.ok || !body) {
    const said =
      typeof body?.error === "string" ? body.error.slice(0, 200) : "";
    console.error(
      JSON.stringify({
        event: "followup_interpret_failed",
        status: response.status,
        error: said,
      }),
    );
    return refused(502, `KB could not answer${said ? `: ${said}` : "."}`);
  }
  return {
    status: 200,
    body: {
      ok: true,
      say: typeof body.say === "string" ? body.say : "",
      action: readAction(body.action),
      ...(body.linkedin && typeof body.linkedin === "object"
        ? { linkedin: body.linkedin as Record<string, unknown> }
        : {}),
      ...(typeof body.ms === "number" ? { ms: body.ms } : {}),
    },
  };
}
