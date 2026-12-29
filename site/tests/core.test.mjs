import test from "node:test";
import assert from "node:assert/strict";
import { CaseFile } from "../js/case-file.js";
import { papersFor } from "../js/rules.js";
import { needToKnow } from "../need-to-know/need-to-know.js";
import { leaks, learns, onlyWhatTheyNeed, withheld } from "../js/disclosure.js";
import { addDays } from "../js/plan.js";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import { calendar } from "../js/calendar.js";
import { plainStatus } from "../js/status-words.js";
import { steadyFetch } from "../js/steady-model.js";

const make = () => new CaseFile({ now: () => new Date(2027, 0, 5, 2, 0) });
const example = () => { const c = make(); c.loadExample(); return c; };
const byType = (c, type) => c.data.items.find((i) => i.type === type);

test("registration is due 21 days after the death, across a year end", () => {
  assert.equal(addDays("2026-12-20", 21), "2027-01-10");
});

test("today is the local date, even just after midnight", () => {
  assert.equal(make().today(), "2027-01-05");
});

test("a nominee needs three papers and no succession certificate", () => {
  const { papers, note } = papersFor({ type: "bank", nominee: "yes", amount: "over_15_lakh" });
  assert.equal(papers.length, 3);
  assert.match(note, /may not ask for a succession certificate/);
});

test("the limit is 15 lakh at most banks and 5 lakh at co-operative banks", () => {
  const item = { type: "bank", nominee: "no", amount: "5_to_15_lakh" };
  assert.ok(!papersFor({ ...item, cooperative: false }).papers.join().includes("Succession"));
  assert.ok(papersFor({ ...item, cooperative: true }).papers.join().includes("Succession"));
});

test("the phone number comes last and waits for every money claim", () => {
  const c = example();
  const steps = c.plan();
  assert.equal(steps.at(-1).type, "mobile");
  for (const type of ["bank", "insurance", "epf"]) assert.ok(steps.at(-1).needs.includes(byType(c, type).id));
});

test("closing the phone early is refused with the reason, unless the family overrides", () => {
  const c = example();
  const phone = byType(c, "mobile").id;
  const refused = c.markDone(phone);
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /sign-in codes/i);
  assert.ok(!c.data.done.includes(phone));
  assert.equal(c.markDone(phone, { override: true }).ok, true);
});

test("steps open up as the ones before them finish", () => {
  const c = example();
  assert.equal(c.markDone("certificate").ok, false);
  assert.equal(c.markDone("register").ok, true);
  assert.equal(c.markDone("certificate").ok, true);
  assert.equal(c.plan().find((s) => s.type === "bank").state, "ready");
});

test("nothing private reaches the agents", () => {
  const c = example();
  const seen = JSON.stringify([c.forAgents(), c.planForAgents(), c.disclosures()]);
  for (const secret of ["Raghav", "Meera", "Daughter", "00000 00000", "0142", "SAMPLE-88", "00000 11111"]) assert.ok(!seen.includes(secret), secret);
});

test("no organisation learns the money, the nominee or the other organisations", () => {
  for (const type of ["bank", "insurance", "epf", "tax", "aadhaar", "mobile"]) {
    for (const field of ["amount", "nominee", "others"]) assert.ok(withheld(type).includes(field));
    const out = onlyWhatTheyNeed(type, { personName: "A", amount: "x", others: "y", nominee: "no" });
    assert.deepEqual(Object.keys(out), ["personName"]);
  }
});

test("a letter names no other organisation", () => {
  const c = example();
  for (const item of c.data.items) {
    const text = c.letter(item.id);
    for (const other of c.data.items) if (other !== item && other.label !== item.label) assert.ok(!text.includes(other.label), `${item.label} names ${other.label}`);
  }
});

test("a letter carries only the fields the reader may learn", () => {
  const c = example();
  c.setPeople({ registrationNo: "REG-77" });
  for (const item of c.data.items) assert.equal(c.letter(item.id).includes("REG-77"), learns(item.type).includes("registrationNo"), item.type);
});

test("the phone warning names every open claim once, in one sentence", () => {
  const c = example();
  c.markDone("register");
  c.markDone("certificate");
  const { consequences } = c.whatIf(byType(c, "mobile").id);
  assert.equal(consequences.length, 1);
  assert.match(consequences[0], /Sahyadri Bank.*Deepam Life.*EPFO.*Aadhaar/);
});

test("release needs the names, happens once, and stays on record", () => {
  const c = make();
  const { id } = c.add({ type: "bank", label: "Sahyadri Bank" });
  assert.match(c.release(id).reason, /not in the chat/);
  c.setPeople({ personName: "A", yourName: "B" });
  assert.equal(c.release(id).ok, true);
  assert.equal(c.release(id).ok, false);
  assert.equal(c.remove(id).ok, false);
  assert.equal(c.data.ledger.length, 1);
});

test("bad input is refused and changes nothing", () => {
  const c = make();
  assert.equal(c.setDate("2027-02-01").ok, false);
  assert.equal(c.setDate("yesterday").ok, false);
  assert.equal(c.add({ type: "casino" }).ok, false);
  assert.equal(c.data.items.length, 0);
});

test("letters write dates in words", () => {
  const c = example();
  const text = c.letter(byType(c, "bank").id);
  assert.match(text, /^5 January 2027\n/);
  assert.doesNotMatch(text, /\d{4}-\d{2}-\d{2}/);
});

test("no letter contains a fact its reader should not have", () => {
  const c = example();
  c.setPeople({ registrationNo: "REG-77" });
  for (const item of c.data.items) {
    const others = c.data.items.filter((i) => i !== item).map((i) => i.label);
    const record = { ...c.data.people, diedOn: c.data.diedOn, ref: item.ref, others };
    assert.deepEqual(leaks(item.type, c.letter(item.id), record), [], item.label);
  }
});

test("need-to-know drops, checks and refuses", () => {
  const rules = needToKnow({ fields: { name: "Name", pin: "PIN", town: "Town" }, allow: { shop: ["name"] } });
  const record = { name: "Asha", pin: "42-17", town: "Rome" };
  assert.deepEqual(rules.share("shop", { ...record, extra: 1 }), { name: "Asha" });
  assert.deepEqual(rules.leaks("shop", "Asha, code 42 17.", record), ["pin"]);
  assert.deepEqual(rules.leaks("shop", "Asha likes chrome", record), []);
  assert.throws(() => rules.share("stranger", record), /No disclosure rule/);
  assert.throws(() => needToKnow({ fields: {}, allow: { shop: ["age"] } }), /unknown field/);
});

const GOOGLE = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const ask = (model, signal) => ({ method: "POST", headers: { authorization: "Bearer k" }, body: JSON.stringify({ model, messages: [] }), signal });

test("a busy Google model hands over to a lighter one and rests", async () => {
  const seen = [];
  const switched = [];
  const steady = steadyFetch({
    onSwitch: (s) => switched.push(s),
    fetch: async (url, init) => {
      const { model } = JSON.parse(init.body);
      seen.push(model);
      assert.equal(init.headers.authorization, "Bearer k");
      return new Response("", { status: model === "models/gemini-3.8-flash" ? 503 : 200 });
    },
  });
  assert.equal((await steady(GOOGLE, ask("models/gemini-3.8-flash"))).status, 200);
  assert.equal((await steady(GOOGLE, ask("models/gemini-3.8-flash"))).status, 200);
  assert.deepEqual(seen, ["models/gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.5-flash-lite"]);
  assert.deepEqual(switched[0], { from: "gemini-3.8-flash", to: "gemini-3.5-flash-lite" });
});

test("a silent model is given up on, but a visitor's stop is final", async () => {
  const silentFirst = (url, init) => new Promise((resolve, reject) => {
    if (JSON.parse(init.body).model !== "slow") return resolve(new Response("", { status: 200 }));
    init.signal.addEventListener("abort", () => reject(init.signal.reason));
  });
  assert.equal((await steadyFetch({ fetch: silentFirst, patience: 20 })(GOOGLE, ask("slow"))).status, 200);
  const stop = new AbortController();
  const waiting = steadyFetch({ fetch: silentFirst, patience: 5000 })(GOOGLE, ask("slow", stop.signal));
  stop.abort();
  await assert.rejects(waiting, { name: "AbortError" });
});

test("a wrong key is not retried, and other providers keep their model", async () => {
  const run = async (url, status) => {
    const seen = [];
    const steady = steadyFetch({ pause: 1, fetch: async (u, init) => { seen.push(JSON.parse(init.body).model); return new Response("", { status }); } });
    assert.equal((await steady(url, ask("m"))).status, status);
    return seen;
  };
  assert.deepEqual(await run(GOOGLE, 401), ["m"]);
  assert.deepEqual(await run("https://api.otari.ai/api/v1/chat/completions", 503), ["m", "m"]);
});

test("agents get dates in words, the bank's time limit, and what to do about a step already taken", () => {
  const c = example();
  const bank = c.planForAgents().find((s) => /Sahyadri/.test(s.title));
  assert.match(bank.timing, /15 calendar days.*plus 4% a year/);
  assert.doesNotMatch(JSON.stringify(c.planForAgents()), /"due":"\d{4}-/);
  assert.match(c.markDone(byType(c, "mobile").id).ifAlreadyDone, /I have already done it/);
  assert.match(make().forAgents().dateOfDeath, /^Not given yet/);
  assert.match(c.checkForAgents(byType(c, "mobile").id).ifAlreadyDone, /can cause a problem.*in person/);
  assert.equal(c.checkForAgents("register").ifAlreadyDone, undefined);
});

test("the waiting line uses plain words", () => {
  assert.equal(plainStatus("Afterword Desks Bank Sahyadri Bank Desk finished; reviewing the result…"), "Asking Sahyadri Bank's assistant…");
  assert.equal(plainStatus("Sequence Keeper is working…"), "Checking the safe order…");
  assert.equal(plainStatus("Planning your request…"), "Planning your request…");
});

test("every file a page's script imports exists", () => {
  const root = new URL("../", import.meta.url);
  const pages = ["site.js", "site-actions.js", ...["bank", "insurer", "phone"].flatMap((d) => [`desks/${d}/site.js`, `desks/${d}/site-actions.js`])].filter((p) => existsSync(new URL(p, root)));
  assert.ok(pages.length >= 2);
  for (const page of pages) {
    for (const [, path] of readFileSync(new URL(page, root), "utf8").matchAll(/(?:from |import\()"(\.[^"]+)"/g)) {
      assert.ok(existsSync(new URL(path, new URL(page, root))), `${page} imports ${path}`);
    }
  }
});

test("every script of ours can be read by a browser", () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const files = readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith(".js") && !/runtime|tests/.test(f));
  assert.ok(files.length > 10);
  // An import of an empty module after the text makes Node read it as a module.
  for (const file of files) {
    const text = readFileSync(`${root}/${file}`, "utf8");
    assert.doesNotThrow(() => stripTypeScriptTypes(text), file);
  }
});

test("when every model is at its limit for the minute, it waits, at most twice, and carries on", async () => {
  let calls = 0;
  const waits = [];
  const refusal = JSON.stringify([{ error: { details: [{ retryDelay: "0.01s" }] } }]);
  const steady = (openAfter) => steadyFetch({ onWait: (s) => waits.push(s), fetch: async () => { calls += 1; return calls > openAfter ? new Response("", { status: 200 }) : new Response(refusal, { status: 429 }); } });
  assert.equal((await steady(4)(GOOGLE, ask("gemini-3.8-flash"))).status, 200);
  assert.deepEqual([calls, waits.length], [5, 1]);
  calls = 0;
  assert.equal((await steady(99)(GOOGLE, ask("gemini-3.8-flash"))).status, 429);
  assert.equal(calls, 6);
});

test("when the last model stumbles too, it takes a breath and tries again", async () => {
  let calls = 0;
  const steady = steadyFetch({ breather: 1, fetch: async () => { calls += 1; return new Response("", { status: calls > 5 ? 200 : 503 }); } });
  assert.equal((await steady(GOOGLE, ask("gemini-3.8-flash"))).status, 200);
  assert.equal(calls, 6);
});

test("a bank's 15 days start when it has every paper, and a late bank gets its letter", () => {
  const c = example();
  const { id } = byType(c, "bank");
  assert.equal(c.handIn(id, "2027-01-06").ok, false);
  assert.equal(c.handIn(byType(c, "mobile").id, "2027-01-04").ok, false);
  assert.deepEqual(c.handIn(id, "2027-01-04"), { ok: true, papersHandedIn: "4 January 2027", bankMustSettleBy: "19 January 2027", bankIsLate: false, daysLeft: 14 });
  assert.equal(c.lateLetter(id), null);
  c.now = () => new Date(2027, 0, 19, 12);
  assert.equal(c.lateLetter(id), null, "the 15th day is still in time");
  c.now = () => new Date(2027, 0, 20, 12);
  const text = c.lateLetter(id);
  assert.match(text, /on 4 January 2027.*settled by 19 January 2027/);
  assert.match(text, /Bank Rate plus 4%/);
  const record = { ...c.data.people, others: c.data.items.filter((i) => i.id !== id).map((i) => i.label) };
  assert.deepEqual(leaks("bank", text, record), []);
  assert.equal(c.clockForAgents(c.item(id)).daysLate, 1);
});

test("the calendar holds the dates and nothing private", () => {
  const c = example();
  c.handIn(byType(c, "bank").id, "2027-01-04");
  const text = calendar(c.plan(), c.today());
  assert.match(text, /DTSTART;VALUE=DATE:20270120/);
  assert.equal(text.match(/BEGIN:VEVENT/g).length, 2);
  assert.doesNotMatch(text, /Raghav|Meera|0142|00000 /);
  assert.ok(text.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
});

test("an assistant is told what the letter really says, without the values", () => {
  const c = example();
  const facts = c.letterFacts(byType(c, "bank").id);
  assert.ok(facts.theLetterGives.includes("Their own account or policy number"));
  assert.ok(facts.stillBlank.includes("Death registration number"));
  assert.ok(facts.leftOutBecauseTheyDoNotNeedIt.includes("Whether there is a nominee"));
  assert.doesNotMatch(JSON.stringify(facts), /Raghav|Meera|0142/);
});

test("no nominee and an unknown amount still lists the heirs' papers", () => {
  const { papers, note } = papersFor({ type: "bank", nominee: "no", amount: "unsure" });
  assert.match(papers.join(), /I-B.*I-C.*I-D.*I-E/);
  assert.match(note, /15 lakh/);
});

test("a dropped connection is tried again on another model", async () => {
  let calls = 0;
  const steady = (bad) => steadyFetch({ breather: 1, fetch: async () => { calls += 1; if (calls <= bad) throw new TypeError("Failed to fetch"); return new Response("", { status: 200 }); } });
  assert.equal((await steady(1)(GOOGLE, ask("gemini-3.8-flash"))).status, 200);
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(steady(99)(GOOGLE, ask("gemini-3.8-flash")), TypeError);
  assert.equal(calls, 5);
});

test("an answer cut off halfway is asked for again, and half of it is never shown", async () => {
  const OTHER = "https://api.otari.ai/api/v1/chat/completions";
  const cutOff = () => new Response(new ReadableStream({
    start: (c) => c.enqueue(new TextEncoder().encode("data: half")),
    pull: (c) => c.error(new TypeError("network error")),
  }, { highWaterMark: 0 }));
  for (const url of [GOOGLE, OTHER]) {
    let calls = 0;
    const steady = (bad) => steadyFetch({ breather: 1, pause: 1, fetch: async () => { calls += 1; return calls <= bad ? cutOff() : new Response("data: all of it", { headers: { "Content-Type": "text/event-stream" } }); } });
    const reply = await steady(1)(url, ask("gemini-3.8-flash"));
    assert.equal(await reply.text(), "data: all of it");
    assert.equal(reply.headers.get("Content-Type"), "text/event-stream");
    assert.equal(calls, 2);
    calls = 0;
    await assert.rejects(steady(99)(url, ask("gemini-3.8-flash")), TypeError);
    assert.ok(calls <= 5);
  }
});

test("stopping the assistant also stops an answer that is still arriving", async () => {
  const stop = new AbortController();
  let calls = 0;
  const fetch = async (url, { signal }) => {
    calls += 1;
    return new Response(new ReadableStream({ start: (c) => signal.addEventListener("abort", () => c.error(signal.reason)) }));
  };
  const waiting = steadyFetch({ fetch })(GOOGLE, ask("gemini-3.8-flash", stop.signal));
  setTimeout(() => stop.abort(), 10);
  await assert.rejects(waiting, { name: "AbortError" });
  assert.equal(calls, 1);
});
