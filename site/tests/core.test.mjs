import test from "node:test";
import assert from "node:assert/strict";
import { CaseFile } from "../js/case-file.js";
import { papersFor } from "../js/rules.js";
import { needToKnow } from "../need-to-know/need-to-know.js";
import { leaks, learns, onlyWhatTheyNeed, withheld } from "../js/disclosure.js";
import { addDays } from "../js/plan.js";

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
