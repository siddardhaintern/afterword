import test from "node:test";
import assert from "node:assert/strict";
import { Trail, found, overshared, privacyLine, readable } from "../js/trail.js";

const VALUES = { "your name": "Meera Example", "your phone number": "98765 43210", "the number for Sahyadri Bank": "0142", "the registration number": "" };
const chat = (content, system = "") => JSON.stringify({ messages: [{ role: "system", content: system }, { role: "user", content }] });

test("private values are found however they are spaced, and not where they only look alike", () => {
  assert.deepEqual(found(chat("call me on 98765-43210"), VALUES), ["your phone number"]);
  assert.deepEqual(found(chat("I am meera, account 0142."), VALUES), ["your name", "the number for Sahyadri Bank"]);
  assert.deepEqual(found(chat("An example family. Step 20142.", "For example"), VALUES), []);
  assert.deepEqual(found(chat("hello", "phone 9876543210"), VALUES), ["your phone number"]);
  assert.deepEqual(found(chat("What will happen?"), { "your name": "" }), []);
});

test("a turn records who asked whom, through a partner site too", () => {
  const t = new Trail(() => VALUES);
  const s = (kind, id, parent, more) => t.see({ phase: "start", kind, id, parent, ...more });
  s("run", "r", undefined, { input: "What does the bank need?" });
  s("agent", "a", "r", { agent: "afterword_guide" });
  t.check(chat("What does the bank need?"));
  s("tool", "t0", "a", { tool: "website_get_case", toolKind: "website" });
  s("tool", "t1", "a", { tool: "afterword_desks_bank_sahyadri_bank_desk", args: { mode: "x", inquiry: "Which papers, without a nominee?" } });
  s("remote_call", "c", "t1", { network: "sahyadri_bank_desk" });
  s("agent", "b", "c", { agent: "bereavement_officer" });
  s("tool", "t2", "b", { tool: "website_get_bereavement_rules", toolKind: "website" });
  t.see({ phase: "note", kind: "agent_result", parent: "c", agent: "bereavement_officer", text: "Annex I-B." });
  t.see({ phase: "note", kind: "agent_result", parent: "r", agent: "afterword_guide", text: "It needs Annex I-B." });
  assert.deepEqual(t.turn.steps, [
    { by: "The guide", did: ["read your list"] },
    { id: "t1", by: "The guide", to: "Sahyadri Bank's own assistant", said: "Which papers, without a nominee?", did: ["read its own published rules"], heard: "Annex I-B.", partner: { overshared: [] } },
  ]);
  assert.equal(t.turn.answer, "It needs Annex I-B.");
  assert.match(privacyLine(t.turn), /^1 request went.*none held/);
});

test("a request to an organisation is checked for things that are not its business", () => {
  assert.deepEqual(overshared("No nominee, 5 to 15 lakh. Also Deepam Life.", ["Deepam Life", "Nila Mobile"]), ["how much money is involved", "Deepam Life"]);
  assert.deepEqual(overshared("Which papers without a nominee?", ["Deepam Life"]), []);
});

test("formatting marks go, words stay", () => {
  assert.equal(readable("It is safer to wait: * **Codes:** go to [the phone](https://x.example/a). ### Today * Register"), "It is safer to wait:\n• Codes: go to the phone.\n\nToday\n• Register");
});

test("the page's check refuses a request that carries a name or number", () => {
  assert.deepEqual(overshared("Claim for Meera Example, account 0142", [], VALUES), ["your name", "the number for Sahyadri Bank"]);
});
