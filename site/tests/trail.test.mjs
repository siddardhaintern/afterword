import test from "node:test";
import assert from "node:assert/strict";
import { guardPartners } from "../need-to-know/partner-gate.js";
import { parseExternalAgent } from "../runtime/kernel.js";
import { consumeRemoteBudget, releaseRemoteBudget } from "../runtime/runner.js";
import { Trail, found, overshared, payFirst, privacyLine, proofOf, readable, readyAnswers, sourcesIn } from "../js/trail.js";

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
  assert.deepEqual(overshared("No nominee, 5 to 15 lakh. Also Deepam Life.", ["Deepam Life", "Nila Mobile"]), ["how much money is involved", "the name Deepam Life"]);
  assert.deepEqual(overshared("Which papers without a nominee?", ["Deepam Life"]), []);
});

test("formatting marks go, words stay", () => {
  assert.equal(readable("It is safer to wait: * **Codes:** go to [the phone](https://x.example/a). ### Today * Register"), "It is safer to wait:\n• Codes: go to the phone.\n\nToday\n• Register");
});

test("the page's check refuses a request that carries a name or number", () => {
  assert.deepEqual(overshared("Claim for Meera Example, account 0142", [], VALUES), ["your name", "the number for Sahyadri Bank"]);
});

test("a stopped partner request is never sent, and may be asked again without the extra", async () => {
  const url = "https://siddardhaintern.github.io/afterword/desks/bank/sahyadri_bank_desk";
  const parsed = parseExternalAgent(url, "https://siddardhaintern.github.io/afterword/");
  const key = `${parsed.origin}::${parsed.agentName}`;
  const sent = [];
  const engine = { resolveRemote: async () => ({ network: { name: "sahyadri_bank_desk" }, func: () => ({}), invoke: async (r) => { sent.push(r.user_message.text); return "ok"; } }) };
  guardPartners(engine, { releaseRemoteBudget, ask: (check) => { if (overshared(check.text).length) check.refusal = "Not sent."; } });
  const composition = { remoteCalls: 0, peerCalls: new Map(), maxRemoteCalls: 4, maxCallsPerPeer: 1, deadline: Date.now() + 60_000 };
  const call = async (text) => {
    assert.equal(consumeRemoteBudget(composition, key), null, "the partner may still be asked");
    return (await engine.resolveRemote()).invoke({ user_message: { text } }, { composition });
  };
  await assert.rejects(call("No nominee, 12 lakh"), /Not sent/);
  assert.equal(await call("No nominee"), "ok");
  assert.deepEqual(sent, ["No nominee"]);
});

test("the recording shows the page stopping a request, and holds nothing private", async () => {
  const { readFileSync } = await import("node:fs");
  const text = readFileSync(new URL("../recording.json", import.meta.url), "utf8");
  const { turns } = JSON.parse(text);
  assert.ok(turns.some((t) => t.steps.some((s) => s.partner?.overshared.length)));
  assert.ok(turns.every((t) => t.answer && t.requests));
  assert.doesNotMatch(text, /Raghav|Meera|0142|key=/);
});

const turnOf = (tool, answer, sources = []) => {
  const t = new Trail(() => VALUES);
  let over;
  t.onOver = (turn) => { over = proofOf(turn); };
  t.see({ phase: "start", kind: "run", id: "r", input: "Do we have to pay his loan?" });
  t.see({ phase: "start", kind: "agent", id: "a", parent: "r", agent: "afterword_guide" });
  t.see({ phase: "start", kind: "tool", id: "t", parent: "a", tool, toolKind: "website" });
  t.cite(sources);
  t.see({ phase: "note", kind: "agent_result", parent: "r", agent: "afterword_guide", text: answer });
  t.see({ phase: "end", kind: "run", id: "r" });
  t.cite([{ label: "late", url: "https://late.example" }]);
  return { over, turn: t.turn };
};
const RULE = "No. Children are not required to pay a parent's loan from their own money. The bank is paid from what was left behind.";

test("an answer about rules with nothing looked up carries a warning", () => {
  assert.equal(turnOf("website_get_case", RULE).over.warn, true);
  assert.equal(turnOf("website_get_case", "You are welcome. Take care of yourself.").over, null);
  assert.equal(turnOf("website_answer_common_question", RULE).over, null);
});

test("sources come from the look-up itself, once each, and only while the answer is being made", () => {
  const source = { label: "RBI", url: "https://rbi.example" };
  const { over, turn } = turnOf("website_answer_common_question", RULE, [source, source]);
  assert.deepEqual(over, { text: "Looked up in:", sources: [source] });
  assert.equal(turn.sources.length, 1);
});

test("only published sources that this site knows are shown", async () => {
  const { questionAction } = await import("../js/questions.js");
  const found = sourcesIn([questionAction().execute({ topics: ["joint_account"] }), { url: "https://evil.example", label: "RBI" }]);
  assert.deepEqual(found.map((s) => s.label.slice(0, 3)), ["RBI", "SBI"]);
});

test("when the AI stops after the look-up, the checked answer is still given", () => {
  const t = new Trail(() => VALUES);
  t.see({ phase: "start", kind: "run", id: "r", input: "We lost the policy." });
  t.keep([{ question: "Lost?", answer: "Claim anyway." }, { question: "Lost?", answer: "Claim anyway." }]);
  t.see({ phase: "end", kind: "run", id: "r", status: "error" });
  const proof = proofOf(t.turn);
  assert.match(proof.text, /did not finish/);
  assert.equal(proof.ready.length, 1);
  assert.equal(proofOf({ answer: "", checked: true, sources: [{ url: "x" }], ready: [] }), null);
});

test("finds that the AI's list left out are added by the page", () => {
  const ready = readyAnswers("get_statement_finds", { ok: true, finds: ["Government life cover (PMJJBY)", "Life insurance: Deepam Life", "Fixed or recurring deposit", "Shares: Varuna, Godavari and 2 more", "Bank locker"].map((what) => ({ what, next: "Ask." })) });
  const left = (answer) => proofOf({ answer, checked: true, ready })?.ready?.map((r) => r.question);
  assert.deepEqual(left("PMJJBY cover, Deepam Life, and a recurring deposit"), ["Shares: Varuna, Godavari and 2 more", "Bank locker"]);
  assert.equal(left("PMJJBY, Deepam Life, a deposit, shares in Varuna, and a locker."), undefined);
  assert.equal(left("Claim PMJJBY first."), undefined);
});

test("a bank check is still given when the AI stops", async () => {
  const { bankDemandAction } = await import("../js/money-actions.js");
  const said = bankDemandAction().execute({ said: "It takes 45 working days. Come only to the home branch.", nominee: "yes" });
  const proof = proofOf({ answer: "", ready: readyAnswers("check_bank_demand", said) });
  assert.ok(proof.ready.length >= 2);
  assert.match(proof.ready[0].question, /: (not allowed|allowed|depends)$/);
  assert.deepEqual(readyAnswers("check_bank_demand", { ok: false }), []);
});

test("the partner gate reads structured data, refuses unpinned code, and needs a way to ask", async () => {
  const sent = [], seen = [];
  const session = { network: { name: "desk" }, func: () => ({}), invoke: async () => { sent.push(1); return "ok"; } };
  const engine = { resolveRemote: async () => session, requestConsent: async () => "allow", onConsent: null };
  guardPartners(engine, { releaseRemoteBudget, ask: (check) => { seen.push(check.text); if (/0142/.test(check.text)) check.refusal = "Not sent."; } });
  const call = async (more) => (await engine.resolveRemote()).invoke({ user_message: { text: "Hello" }, ...more }, {});
  await assert.rejects(call({ sly_data: { account: "0142" } }), /Not sent/);
  assert.equal(await call({ sly_data: {} }), "ok");
  assert.equal(seen.at(-1), "Hello");
  session.bundleUrl = "https://partner.example/tools.js";
  await assert.rejects(call(), /without a fingerprint/);
  assert.equal(sent.length, 1);
  assert.equal(await engine.requestConsent({}), "decline");
  engine.onConsent = async () => "allow";
  assert.equal(await engine.requestConsent({}), "allow");
});

test("the page itself spots a fee before a claim, or a request for a code", () => {
  for (const said of ["Your father's claim is approved. To release it, pay a processing fee of Rs 4,999 today by UPI", "Claim ke liye 2000 fees abhi bhejo", "They want GST deposited, then the officer will transfer it. Pay within 2 hours", "They will release his insurance money if I pay 5,000 rupees first by UPI. Is it real?", "The caller asked me to share the OTP", "OTP batao", "क्लेम के लिए आज फीस भेजें"]) assert.ok(payFirst(said), said);
  for (const said of ["What did you find in the statement?", "Do we have to pay his loan?", "Do I pay the loan first, or register the death today?", "The bank charged a penalty for closing the FD", "What do I do about the ATM PIN?", "There is a nominee. Which papers do I send?", "Is there a tax on gold jewellery?", "Can I still use her UPI PIN?"]) assert.ok(!payFirst(said), said);
});
