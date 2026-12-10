// Voice mode's in-page rules (src/client.ts): which utterances the page
// handles itself, which go to KB, the rule that a question never posts or
// edits the draft, the spoken card opener, the per-card conversation and the
// read-back before a post.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cardSummary,
  guardVoiceAction,
  isQuestion,
  pushTurn,
  readBack,
  voiceCommand,
} from "./client.ts";

test("the simple commands are handled in the page, filler and all", () => {
  assert.equal(voiceCommand("Next"), "next");
  assert.equal(voiceCommand("next one please"), "next");
  assert.equal(voiceCommand("skip"), "next");
  assert.equal(voiceCommand("go back"), "prev");
  assert.equal(voiceCommand("previous"), "prev");
  assert.equal(voiceCommand("say that again"), "repeat");
  assert.equal(voiceCommand("Yes."), "yes");
  assert.equal(voiceCommand("yep"), "yes");
  assert.equal(voiceCommand("confirm"), "yes");
  assert.equal(voiceCommand("no"), "no");
  assert.equal(voiceCommand("cancel"), "no");
  assert.equal(voiceCommand("stop"), "stop");
});

test("only a whole utterance is a command; anything longer goes to KB", () => {
  assert.equal(voiceCommand("next steps with Dana"), null);
  assert.equal(voiceCommand("yes tell Nate to follow up"), null);
  assert.equal(voiceCommand("no reply yet, snooze it"), null);
  assert.equal(voiceCommand("when did we last email her"), null);
});

test("questions are told from instructions by their opening word", () => {
  for (const q of [
    "when did we last email her",
    "did he ever reply",
    "what did Shrina say on this one",
    "is she still at Goldman",
    "what's his title now",
  ]) {
    assert.equal(isQuestion(q), true, q);
  }
  for (const c of [
    "post it",
    "tell Nate to send the Q3 letter",
    "can you change Friday to Monday",
    "snooze to January",
  ]) {
    assert.equal(isQuestion(c), false, c);
  }
});

test("a question never posts or changes the draft, whatever KB answered", () => {
  assert.deepEqual(guardVoiceAction({ type: "post" }, true, "Following up"), {
    type: "none",
  });
  assert.deepEqual(
    guardVoiceAction({ type: "set_draft", arg: "new" }, true, "Following up"),
    { type: "none" },
  );
  // A question may still move the deck or open the history.
  assert.deepEqual(guardVoiceAction({ type: "open_history" }, true, ""), {
    type: "open_history",
  });
});

test("an instruction may set the draft, and a post needs one", () => {
  assert.deepEqual(
    guardVoiceAction({ type: "set_draft", arg: "Hi" }, false, ""),
    {
      type: "set_draft",
      arg: "Hi",
    },
  );
  assert.deepEqual(guardVoiceAction({ type: "post" }, false, "Hi"), {
    type: "post",
  });
  assert.deepEqual(guardVoiceAction({ type: "post" }, false, "  "), {
    type: "none",
  });
  assert.deepEqual(guardVoiceAction({ type: "search", arg: "" }, false, ""), {
    type: "none",
  });
});

test("the card opener says who, the status, the last touch and KB's suggestion", () => {
  assert.equal(
    cardSummary({
      name: "Alpha Fund II",
      lp: "Alpha Family Office",
      status: "Contacted",
      latest: "Last: Nov 3, 2026 · Email · Sent the deck",
      nextTouch: "Dec 9, 2026",
      suggestion: "@Kernel Bottie snooze to January",
    }),
    "Alpha Fund II, Alpha Family Office. Status Contacted. Last touch Nov 3, 2026: Email, Sent the deck. KB suggests: Kernel Bottie snooze to January",
  );
  assert.equal(
    cardSummary({
      name: "Alpha Family Office",
      lp: "Alpha Family Office",
      status: "",
      latest: "No interactions logged yet.",
      nextTouch: "",
      suggestion: "",
    }),
    "Alpha Family Office. Nothing logged yet.",
  );
});

test("a card's conversation keeps the last turns, so a follow-up has its referent", () => {
  let h: { role: "jon" | "kb"; text: string }[] = [];
  for (let i = 0; i < 6; i++) {
    h = pushTurn(h, "jon", `q${i}`, 4);
    h = pushTurn(h, "kb", `a${i}`, 4);
  }
  assert.deepEqual(
    h.map((t) => t.text),
    ["q4", "a4", "q5", "a5"],
  );
  assert.equal(pushTurn(h, "kb", "  ", 4), h);
});

test("the read-back speaks the comment without the @ signs and asks for a yes", () => {
  assert.equal(
    readBack("@Nate Example can you send Dana the letter?"),
    "Here's the comment: Nate Example can you send Dana the letter. Post it?",
  );
});
