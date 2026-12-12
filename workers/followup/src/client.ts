// The deck's pure in-page rules, shared by the page script and the tests. The
// page receives each function's own source (pages.ts → clientScript), so every
// function here must be self-contained: no imports, and no call to another
// module-level binding, or the copy in the browser would reference a name that
// is not there.

/** A Campaign as search sees it. */
export interface SearchEntry {
  name: string;
  lp: string;
  contacts: string[];
  rep: string;
}

/** The positions in the deck whose Campaign, LP, contacts or Representative
 * match every word of the query, case- and accent-insensitively, in deck
 * order. A word matches the start of any word in those fields. */
export function searchDeck(
  entries: SearchEntry[],
  query: string,
  limit = 8,
): number[] {
  const fold = (s: string): string =>
    s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ø/gi, "o").toLowerCase();
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  const found: number[] = [];
  entries.forEach((entry, index) => {
    if (found.length >= limit) return;
    const words = fold(
      [entry.name, entry.lp, ...entry.contacts, entry.rep].join(" "),
    ).split(/[^\p{L}\p{N}]+/u);
    if (terms.every((t) => words.some((w) => w.startsWith(t)))) {
      found.push(index);
    }
  });
  return found;
}

/** The URL hash for a shown card: the one record of which Campaign is open,
 * so it is visible in the address bar and shareable. Not an element id, so
 * the browser never scroll-jumps to it on load. */
export function hashForCard(id: string): string {
  return "#/" + encodeURIComponent(id);
}

/** The Campaign a `#/<id>` URL hash names, or null for anything else (no
 * hash, junk). */
export function cardIdFromHash(hash: string): string | null {
  const m = /^#\/(.+)$/.exec(hash);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]) || null;
  } catch {
    return null;
  }
}

/** The highlighted option after an arrow key, wrapping at both ends; -1 means
 * nothing is highlighted yet, so Down lands on the first and Up on the last. */
export function moveHighlight(
  current: number,
  count: number,
  delta: number,
): number {
  if (count <= 0) return -1;
  if (current < 0) return delta > 0 ? 0 : count - 1;
  return (((current + delta) % count) + count) % count;
}

/** The box after a macro: the macro REPLACES the box when it is empty or still
 * holds exactly what the previous macro put there, and is appended on its own
 * line once the user has typed anything. */
export function applyMacro(
  current: string,
  lastMacro: string | null,
  text: string,
): string {
  const untouched =
    current.trim() === "" || (lastMacro !== null && current === lastMacro);
  if (untouched) return text;
  return current.replace(/\s+$/, "") + "\n" + text;
}

/** What every comment box starts with: KB's mention and a space, so moving to
 * the next card and dictating asks KB without saying its name. */
export function prefillComment(kbName: string): string {
  return `@${kbName} `;
}

/** Whether there is anything to post: the button stays disabled while the
 * box is empty or still holds only the prefill, and nothing is attached,
 * since a submit only ever posts. */
export function canPost(text: string, files: number, prefill = ""): boolean {
  const said = text.trim();
  return (said !== "" && said !== prefill.trim()) || files > 0;
}

/** Whether the page can shrink this file by re-encoding it as a JPEG: any
 * raster image the browser can draw. */
export function shrinkable(type: string): boolean {
  return /^image\//.test(type) && type !== "image/svg+xml";
}

/** Which of a batch of picked, pasted or dropped files the page keeps, and why
 * it dropped the rest. Any file Airtable takes is fine; a raster image over
 * the size limit is kept (the page shrinks it before sending), any other file
 * over it is refused. The Worker checks again. */
export function acceptFiles(
  existing: unknown[],
  incoming: { type: string; name: string; size: number }[],
  limits: { maxFiles: number; maxBytes: number },
): { keep: number[]; rejected: string[] } {
  const keep: number[] = [];
  const rejected: string[] = [];
  let count = existing.length;
  incoming.forEach((file, index) => {
    const name = file.name || "A file";
    const image = /^image\//.test(file.type) && file.type !== "image/svg+xml";
    if (file.size > limits.maxBytes && !image) {
      rejected.push(
        `${name} is over Airtable's ${Math.round(limits.maxBytes / 1048576)} MB limit`,
      );
    } else if (count >= limits.maxFiles) {
      rejected.push(`only ${limits.maxFiles} files per post`);
    } else {
      keep.push(index);
      count++;
    }
  });
  return { keep, rejected: [...new Set(rejected)] };
}

/** The scale that brings a w×h photo under `maxBytes` as a JPEG, assuming
 * bytes grow with pixel area. `bytes` is the last encoding's size; the page
 * re-encodes at this scale (with a margin) until the result fits. */
export function shrinkScale(bytes: number, maxBytes: number): number {
  if (bytes <= maxBytes) return 1;
  return Math.sqrt(maxBytes / bytes) * 0.9;
}

/** How many cards fit side by side: as many `slot`-wide cards as the width
 * holds, rounded down to an odd number so there is always a true center, never
 * fewer than one (the phone layout) and never more than `max`. */
export function visibleCount(width: number, slot: number, max = 5): number {
  const fit = Math.max(1, Math.floor(width / slot));
  const cap = max % 2 === 1 ? max : max - 1;
  return Math.max(1, Math.min(fit % 2 === 1 ? fit : fit - 1, cap));
}

/** The deck index shown in each of `visible` slots, with the selected card
 * always in the center slot; -1 is an empty slot past either end of the list,
 * so the selected card stays centered rather than the row shifting. */
export function carouselSlots(
  at: number,
  total: number,
  visible: number,
): number[] {
  const half = Math.floor(visible / 2);
  return Array.from({ length: visible }, (_, slot) => {
    const index = at - half + slot;
    return index >= 0 && index < total ? index : -1;
  });
}

/** One line of a streamed submit: a phase as it starts, or, last, the
 * outcome (`done`). */
export interface SubmitEvent {
  phase?: "upload" | "comment";
  n?: number;
  of?: number;
  done?: boolean;
  ok?: boolean;
  message?: string;
  reason?: string;
}

/** Reads a streamed submit's NDJSON body, handing each phase to `onEvent`,
 * and resolves with the closing outcome line. A body that ends without one
 * was cut off, which throws. */
export async function readSubmit(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: SubmitEvent) => void,
): Promise<SubmitEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  for (;;) {
    const { value, done } = await reader.read();
    buffered += decoder.decode(value, { stream: !done });
    const lines = buffered.split("\n");
    buffered = done ? "" : (lines.pop() ?? "");
    for (const line of lines) {
      if (!line.trim()) continue;
      const event: SubmitEvent = JSON.parse(line);
      if (event.done) return event;
      onEvent(event);
    }
    if (done) throw new Error("The submit ended without an outcome.");
  }
}

/** What the page lends a submit: its attachments, the button and the inputs
 * around it, and the two network-facing steps. */
export interface SubmitIO<F extends { name: string; size: number }> {
  files: F[];
  maxBytes: number;
  /** Disables the button and freezes the box, macros, reasons, attachments
   * and mention list; `false` gives them back as they were. */
  lock(busy: boolean): void;
  label(text: string): void;
  /** The longer error under the button; "" clears it. */
  detail(text: string): void;
  /** The file as it will be sent: an oversized photo re-encoded smaller. */
  prepare(file: F): Promise<F>;
  send(files: F[], onEvent: (event: SubmitEvent) => void): Promise<SubmitEvent>;
  /** Clears the card and moves on; called once the button reads its ✓. */
  posted(): void;
}

/** One press of the submit button. The controls lock at once, so a second
 * press cannot double-post, and the button's label follows the steps the
 * Worker reports as it takes them. A failure gives every control back with
 * the typed text and attachments untouched, the reason in the button and the
 * full sentence under it, and the deck stays on this card. */
export async function submitFlow<F extends { name: string; size: number }>(
  io: SubmitIO<F>,
): Promise<boolean> {
  io.lock(true);
  io.detail("");
  const fail = (reason: string, detail: string): boolean => {
    io.lock(false);
    io.label(`Failed: ${reason}, tap to retry`);
    io.detail(detail);
    return false;
  };
  const total = io.files.length;
  const limit = `${Math.round(io.maxBytes / 1048576)} MB`;
  try {
    const files: F[] = [];
    for (const [i, original] of io.files.entries()) {
      if (original.size > io.maxBytes) {
        io.label(`Shrinking ${i + 1} of ${total}…`);
      }
      const file = await io.prepare(original);
      if (file.size > io.maxBytes) {
        return fail(
          `file over ${limit}`,
          `${file.name || "A file"} is still over Airtable's ${limit} limit. Remove it or use a smaller one.`,
        );
      }
      files.push(file);
    }
    io.label(total ? `Uploading 1 of ${total}…` : "Posting comment…");
    const outcome = await io.send(files, (event) => {
      if (event.phase === "upload") {
        io.label(`Uploading ${event.n} of ${event.of}…`);
      } else if (event.phase === "comment") {
        io.label("Posting comment…");
      }
    });
    if (!outcome.ok) {
      return fail(
        outcome.reason || "not saved",
        outcome.message || "That did not go through. Try again.",
      );
    }
  } catch {
    return fail("network error", "That did not go through. Try again.");
  }
  io.label("Posted ✓");
  io.posted();
  return true;
}

/** What KB's suggest routes answer: an `id` to a start, a `status` to a poll,
 * or `ok: false` with the sentence to show. */
export interface SuggestReply {
  ok?: boolean;
  id?: string;
  status?: string;
  text?: string;
  message?: string;
}

/** What the page lends one press of "Make suggestion". */
export interface SuggestIO {
  /** Disables the chip and labels it "Thinking…"; `false` gives it back. */
  lock(busy: boolean): void;
  start(): Promise<SuggestReply>;
  poll(id: string): Promise<SuggestReply>;
  wait(ms: number): Promise<void>;
  /** Puts the suggestion in the box by the macro rules (applyMacro). */
  fill(text: string): void;
  /** The sentence on the card's result line; "" clears it. */
  detail(text: string): void;
}

/** One press of "Make suggestion": ask, then poll every `every` ms, at most
 * `polls` times, until KB's text is ready, which goes in the box. It never
 * posts. A poll that throws (a phone dropping the network for a moment)
 * counts as still pending; a refusal, an error from KB or running out of
 * polls puts the reason on the result line and gives the chip back. */
export async function suggestFlow(
  io: SuggestIO,
  every = 2000,
  polls = 90,
): Promise<boolean> {
  io.lock(true);
  io.detail("");
  const fail = (message: string): boolean => {
    io.lock(false);
    io.detail(message);
    return false;
  };
  let started: SuggestReply;
  try {
    started = await io.start();
  } catch {
    return fail("The suggestion did not start: network error. Try again.");
  }
  if (!started.ok || !started.id) {
    return fail(started.message || "KB could not start a suggestion.");
  }
  for (let i = 0; i < polls; i++) {
    await io.wait(every);
    let reply: SuggestReply;
    try {
      reply = await io.poll(started.id);
    } catch {
      continue;
    }
    if (!reply.ok)
      return fail(reply.message || "KB could not make a suggestion.");
    if (reply.status === "done" && reply.text) {
      io.lock(false);
      io.fill(reply.text);
      return true;
    }
  }
  return fail(
    "KB is still thinking about this one. Try Make suggestion again in a minute.",
  );
}

/** The voice commands the page handles itself, with no model call. */
export type VoiceCommand = "next" | "prev" | "repeat" | "yes" | "no" | "stop";

/** The command a whole utterance is, or null when it is anything else (which
 * goes to KB). Only the WHOLE utterance counts, give or take "please" and
 * filler, so "next steps with Dana" is not "next". */
export function voiceCommand(transcript: string): VoiceCommand | null {
  const t = transcript
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .replace(/\b(please|okay|ok|kb|hey|um|uh|the|one|card)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words: Record<string, VoiceCommand> = {
    next: "next",
    "go next": "next",
    skip: "next",
    "next campaign": "next",
    previous: "prev",
    prev: "prev",
    back: "prev",
    "go back": "prev",
    repeat: "repeat",
    "say again": "repeat",
    "say that again": "repeat",
    again: "repeat",
    yes: "yes",
    yeah: "yes",
    yep: "yes",
    confirm: "yes",
    "yes post": "yes",
    "yes post it": "yes",
    "do it": "yes",
    no: "no",
    nope: "no",
    cancel: "no",
    "don't post": "no",
    "don't": "no",
    stop: "stop",
    "stop listening": "stop",
    "voice off": "stop",
    "that's all": "stop",
  };
  return words[t] ?? null;
}

/** Whether an utterance asks something rather than tells KB to do something.
 * Speech recognition adds no "?", so this reads the opening word; "can you…"
 * is a request. Mirrors kernelbot's followup-interpret route. */
export function isQuestion(transcript: string): boolean {
  const t = transcript.trim().toLowerCase();
  if (/^(can|could|would|will) you\b/.test(t) || /^please\b/.test(t)) {
    return false;
  }
  if (t.endsWith("?")) return true;
  return /^(what|what's|whats|when|when's|who|who's|whom|whose|where|where's|why|how|how's|which|did|does|do|is|isn't|are|aren't|was|wasn't|were|has|hasn't|have|haven't|had|any|anything)\b/.test(
    t,
  );
}

/** KB's action as the page will carry it out. A question can only ever be
 * answered: it never sets the draft and never starts a post, whatever came
 * back. A post needs a draft. */
export function guardVoiceAction(
  action: { type: string; arg?: string },
  question: boolean,
  draft: string,
): { type: string; arg?: string } {
  if ((action.type === "set_draft" || action.type === "post") && question) {
    return { type: "none" };
  }
  if (action.type === "post" && !draft.trim()) return { type: "none" };
  if (
    (action.type === "set_draft" || action.type === "search") &&
    !(action.arg || "").trim()
  ) {
    return { type: "none" };
  }
  return action;
}

/** What voice mode reads of a card. */
export interface VoiceCard {
  name: string;
  lp: string;
  status: string;
  /** The card's "Last:" line, as shown. */
  latest: string;
  nextTouch: string;
  /** KB's suggested comment, once it has landed. */
  suggestion: string;
}

/** The card's spoken opener, about two sentences: who, status, the last
 * touch and when, and KB's suggestion when it has landed. */
export function cardSummary(card: VoiceCard): string {
  const who =
    card.lp && card.lp !== card.name && !card.name.includes(card.lp)
      ? `${card.name}, ${card.lp}`
      : card.name;
  const last = card.latest
    .replace(/^Last:\s*/, "")
    .split(" · ")
    .filter(Boolean);
  const touch = /^No interactions/.test(card.latest)
    ? "Nothing logged yet."
    : last.length
      ? `Last touch ${last[0]}${last.length > 1 ? `: ${last.slice(1).join(", ")}` : ""}.`
      : "";
  const status = card.status ? ` Status ${card.status}.` : "";
  const next = card.suggestion
    ? ` KB suggests: ${card.suggestion.replace(/@/g, "")}`
    : "";
  return `${who}.${status} ${touch}${next}`.replace(/\s+/g, " ").trim();
}

/** One turn added to a card's voice conversation, keeping the last `max`, so
 * a follow-up ("did she reply?") resolves against what was just said. */
export function pushTurn(
  history: { role: "jon" | "kb"; text: string }[],
  role: "jon" | "kb",
  text: string,
  max = 8,
): { role: "jon" | "kb"; text: string }[] {
  if (!text.trim()) return history;
  return [...history, { role, text: text.trim() }].slice(-max);
}

/** What KB reads back before a post; only a yes after this posts. */
export function readBack(draft: string): string {
  const said = draft
    .replace(/@/g, "")
    .trim()
    .replace(/[.?!]+$/, "");
  return `Here's the comment: ${said}. Post it?`;
}
