import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aboutAccount, readDate, readMoney } from "../statement/read-statement.js";
import { findMoney, whatIsThis } from "../statement/find-money.js";
import { openStatement, readText, StatementError } from "../statement/open-file.js";
import { explain } from "../js/found.js";
import { checkBank, replyToBank } from "../js/bank-says.js";
import { bankDemandAction, statementLineAction } from "../js/money-actions.js";
import { CaseFile } from "../js/case-file.js";
import { writeLetter } from "../js/letters.js";
import { TYPES } from "../js/rules.js";

const kinds = (read, options) => findMoney(read.rows, options).finds.map((f) => f.kind);
const row = (text, debit = 0, credit = 0, date = "2026-06-10") => ({ date, text, debit, credit, balance: null });

test("dates and money are read the way Indian banks write them", () => {
  assert.equal(readDate("05/04/26"), "2026-04-05");
  assert.equal(readDate("5 Apr 2026"), "2026-04-05");
  assert.equal(readDate("05-APR-2026"), "2026-04-05");
  for (const iso of ["2026-04-05", "2026-04-05T10:20", "2026/4/5", "2026-04-05 10:20:33"]) assert.equal(readDate(iso), "2026-04-05");
  for (const no of ["31/13/2026", "567302", "12345678", "hello", ""]) assert.equal(readDate(no), "");
  assert.deepEqual(readMoney("Rs. 1,23,456.78 Dr"), { value: 123456.78, side: "debit" });
  assert.deepEqual(readMoney("436.00"), { value: 436, side: "" });
  assert.equal(readMoney("PMJJBY"), null);
});

test("the sample PDF: every row is read, every balance adds up, every planted find is found", async () => {
  const read = await openStatement(new File([readFileSync(new URL("../sample-statement.pdf", import.meta.url))], "s.pdf"));
  assert.equal(read.rows.length, 173);
  assert.equal(read.agree, 172);
  const about = aboutAccount(read.top);
  assert.deepEqual(about, { ifsc: "SAHY0000142", holder: "RAGHAV EXAMPLE", nominee: "no" });
  const found = findMoney(read.rows, { about, diedOn: "2026-12-20" });
  assert.deepEqual(found.finds.map((f) => f.kind), ["pmjjby", "pmsby", "life", "employer", "account", "deposit", "fund", "shares", "apy", "locker", "general"]);
  assert.equal(found.sure, 200000);
  assert.equal(found.afterDeath.length, 1);
});

const LAYOUTS = {
  "comma file with title lines": "Account Name : MRS LEELA SAMPLE\nNomination : Registered\nTxn Date,Value Date,Description,Ref No./Cheque No.,Debit,Credit,Balance\n28 May 2026,28 May 2026,\"PMJJBY RENEWAL, 26-27\",,436.00,,\"9,564.00\"\n01 Jun 2026,01 Jun 2026,BY SALARY NILA MILLS,,,\"20,000.00\",\"29,564.00\"\n05 Jun 2026,05 Jun 2026,TO LOCKER RENT,,\"1,500.00\",,\"28,064.00\"",
  "tabs, saved as .xls": "Date\tNarration\tChq./Ref.No.\tValue Dt\tWithdrawal Amt.\tDeposit Amt.\tClosing Balance\n28/05/26\tPMJJBY RENEWAL\t0\t28/05/26\t436.00\t\t9564.00\n01/06/26\tNEFT SALARY NILA MILLS\t0\t01/06/26\t\t20000.00\t29564.00\n05/06/26\tLOCKER RENT 26\t0\t05/06/26\t1500.00\t\t28064.00",
  "one amount column with Dr and Cr": "Tran Date;Particulars;Amount;Dr/Cr;Balance\n28-05-2026;PMJJBY;436.00;DR;9564.00\n01-06-2026;SALARY NILA MILLS;20000.00;CR;29564.00\n05-06-2026;LOCKER RENT;1500.00;DR;28064.00",
  "newest first": "Date,Details,Debit,Credit,Balance\n05/06/2026,LOCKER RENT,1500.00,,28064.00\n01/06/2026,SALARY NILA MILLS,,20000.00,29564.00\n28/05/2026,PMJJBY,436.00,,9564.00",
  "a web page saved as .xls": "<table><tr><td>Date</td><td>Description</td><td>Debit</td><td>Credit</td><td>Balance</td></tr><tr><td>28/05/2026</td><td>PMJJBY</td><td>436.00</td><td></td><td>9564.00</td></tr><tr><td>01/06/2026</td><td>SALARY NILA MILLS</td><td></td><td>20000.00</td><td>29564.00</td></tr><tr><td>05/06/2026</td><td>LOCKER RENT</td><td>1500.00</td><td></td><td>28064.00</td></tr></table>",
  "pasted lines": "Opening balance 10,000.00\n28/05/2026 PMJJBY RENEWAL 436.00 9,564.00\n01/06/2026 BY SALARY NILA MILLS 20,000.00 29,564.00\n05/06/2026 LOCKER RENT 1,500.00 28,064.00",
  "bank SMS": "Dear Customer, your A/c XX1234 is debited by Rs.436.00 on 28-05-2026 for PMJJBY. Avl Bal Rs 9,564.00\nA/c XX1234 credited with Rs 20,000.00 on 01-06-2026 SALARY NILA MILLS. Avl Bal Rs.29,564.00\nRs 1,500.00 debited from a/c XX1234 on 05-06-2026 towards LOCKER RENT. Bal Rs 28,064.00",
};
for (const [name, text] of Object.entries(LAYOUTS)) {
  test(`reads a statement as ${name}`, () => {
    const read = readText(text);
    assert.deepEqual(read.rows.map((r) => [r.date, r.debit, r.credit, r.balance]), [["2026-05-28", 436, 0, 9564], ["2026-06-01", 0, 20000, 29564], ["2026-06-05", 1500, 0, 28064]]);
    assert.equal(read.agree, 2);
    assert.deepEqual(kinds(read), ["pmjjby", "employer", "locker"]);
  });
}

test("words that banks cut, shorten or misspell are still found", () => {
  for (const [text, kind, inward] of [["DEBIT-ACHDr PM JEEVAN JYO TI BIMA", "pmjjby"], ["ACH D- LIC OF INDIA-88", "life"], ["ACH D- HDFCLIFEINSUR ANCE", "life"], ["ICICI PRU LIFE", "life"], ["NATIONAL INSURACNE OC LTD", "general"], ["NEFT KAVERI LTD SALA RY MAY", "employer", 1], ["ACH C- INFOSYS LIMITED-123", "shares", 1], ["ACH D- INDIAN CLEARING CORP-AB", "fund"], ["TO GOLD LOAN INT", "gold"], ["ACH/LICHFL/88", "loan"], ["APY_500123_MAY", "apy"]]) {
    assert.equal(whatIsThis(inward ? row(text, 0, 900) : row(text, 900))?.kind, kind, text);
  }
});

test("shops, people and bank charges are not mistaken for claims", () => {
  for (const text of ["POS MAX LIFESTYLE", "UPI-LICIOUS-PAY", "UPI-SIPRA DAS", "UPI/MF HUSSAIN ART", "POS LIFE CARE HOSPITAL", "NPCI NON RD CHG", "UPI-FDOOR", "NEFT-RTGS CHARGES", "ATM WDL"]) assert.equal(whatIsThis(row(text, 500)), null, text);
  assert.equal(whatIsThis(row("ACH C- PAHAL HPCL LPG", 0, 200)), null);
});

test("the ₹2 lakh cover is claimed only for the year that was paid for", () => {
  const look = (debited, diedOn) => findMoney([row("PMJJBY RENEWAL", 436, 0, debited), row("UPI-TEA", 10, 0, diedOn)], { diedOn });
  assert.equal(look("2026-05-28", "2026-12-20").sure, 200000);
  assert.equal(look("2025-05-28", "2026-05-31").sure, 200000);
  const lapsed = look("2025-05-28", "2026-06-02");
  assert.equal(lapsed.sure, 0);
  assert.equal(lapsed.finds[0].state, "lapsed");
  assert.equal(look("2026-12-10", "2026-12-20").finds[0].firstMonth, true);
  // An old statement with no date of death is a question, not a sum.
  const old = findMoney([row("PMJJBY", 330, 0, "2021-05-28"), row("TEA", 10, 0, "2021-06-28")], { today: "2026-12-28" });
  assert.equal(old.sure, 0);
  assert.match(explain(old.finds[0]).worth, /if they died by 31 May 2022/);
  assert.equal(findMoney([row("PMJJBY", 436)], { today: "2026-12-28" }).sure, 200000);
  // Two accounts paid for it, but it pays once.
  assert.equal(findMoney([row("PMJJBY", 436), row("PMJJBY", 436)]).sure, 200000);
  // A payment that was turned back bought nothing.
  assert.deepEqual(findMoney([row("PMJJBY RETURN INSUFFICIENT FUNDS", 436)]).finds, []);
});

test("an unnamed ₹436 is a question, and never a sum", () => {
  const { finds, sure } = findMoney([row("INSTA DR 0098", 436)]);
  assert.equal(finds[0].kind, "price436");
  assert.equal(sure, 0);
});

test("a second account in the same name is found, and other people's are not", () => {
  const about = { holder: "RAGHAV EXAMPLE", ifsc: "SAHY0000142", nominee: "" };
  const at = (text) => findMoney([row(text, 5000)], { about, codes: { HDFC: "HDFC Bank" } }).finds.map((f) => [f.kind, f.who]);
  assert.deepEqual(at("NEFT-HDFC0001234-RAGHAV EXAM PLE-SELF"), [["account", "HDFC Bank"]]);
  assert.deepEqual(at("NEFT-HDFC0001234-SUNITA EXAMPLE"), []);
  assert.deepEqual(at("NEFT-SAHY0000999-RAGHAV EXAMPLE"), []);
});

test("every kind of find has words, and everything it adds fits in the plan with a letter", () => {
  const all = ["pmjjby", "pmsby", "life", "employer", "account", "deposit", "fund", "shares", "apy", "nps", "savings", "locker", "general", "gold", "loan", "card", "pension", "price436"];
  const file = new CaseFile({ now: () => new Date("2026-12-28T10:00:00") });
  for (const kind of all) {
    const t = explain({ kind, who: "", last: "2026-06-10", amount: 100, times: 1, rows: [], state: "strong", coveredUntil: "2027-05-31" });
    for (const key of ["title", "why", "next"]) assert.ok(t[key] && !/undefined|NaN/.test(t[key]), `${kind} ${key}`);
    for (const item of t.add) if (TYPES[item.type]) file.add(item);
  }
  assert.ok(file.data.items.length >= 9);
  for (const step of file.plan()) assert.ok(step.title && step.papers && !/undefined/.test(step.title));
  for (const item of file.data.items) assert.doesNotMatch(writeLetter(item, file.record(item), "2026-12-28"), /undefined/);
});

test("files that cannot be read say what to do instead", async () => {
  const open = (bytes, name = "x") => openStatement(new File([bytes], name));
  await assert.rejects(open(new Uint8Array([0xff, 0xd8, 0xff])), (e) => e instanceof StatementError && /photo/.test(e.message));
  await assert.rejects(open(new Uint8Array([0xd0, 0xcf, 0x11])), /CSV/);
  await assert.rejects(open("hello, this is a recipe"), /could not find any transactions/);
  await assert.rejects(open(""), /could not find any transactions/);
  await assert.rejects(open("%PDF-1.4 broken"), /could not be opened/);
});

const verdicts = (said, about) => Object.fromEntries(checkBank(said, about).points.map((p) => [p.id, p.verdict]));
test("a bank's demands are checked against the right paragraph", () => {
  const said = "Bring a succession certificate and two guarantors, at the home branch only. It takes 45 days.";
  assert.deepEqual(verdicts(said, { nominee: "yes" }), { succession: "no", surety: "no", branch: "no", wait: "no" });
  assert.equal(verdicts(said, { nominee: "no", amount: "5_to_15_lakh" }).surety, "no");
  assert.equal(verdicts(said, { nominee: "no", amount: "5_to_15_lakh", cooperative: true }).surety, "depends");
  assert.equal(verdicts(said, { nominee: "no", amount: "over_15_lakh" }).succession, "depends");
  assert.equal(verdicts(said, { nominee: "no", dispute: true }).succession, "yes");
  assert.equal(verdicts(said, { nominee: "yes", dispute: true }).succession, "no");
  assert.deepEqual(verdicts("court se succession certificate lao, do guarantor chahiye, 2 mahine lagenge", { nominee: "yes" }), { succession: "no", surety: "no", wait: "no" });
  assert.deepEqual(verdicts("आपको उत्तराधिकार प्रमाण पत्र लाना होगा, 60 दिन लगेंगे", { nominee: "yes" }), { succession: "no", wait: "no" });
  assert.match(checkBank("The locker will be opened after 30 days").points[0].says, /₹5,000/);
});

test("the checker stays quiet about what a bank did not ask, or the rules do not cover", () => {
  assert.deepEqual(verdicts("A succession certificate is not required.", { nominee: "yes" }), {});
  assert.deepEqual(verdicts("We will settle it within 15 days.", {}), {});
  assert.deepEqual(verdicts("He banked here for the last 20 years.", {}), {});
  assert.deepEqual(verdicts("Please come tomorrow with your Aadhaar.", {}), {});
  assert.equal(checkBank("For PPF bring a legal heir certificate").outside, true);
  assert.equal(replyToBank(checkBank("NOC from other heirs", { nominee: "no" }).points, "today"), "");
});

test("the shared look-ups answer other sites without any family's data", () => {
  const demand = bankDemandAction().execute({ said: "Bring a succession certificate", nominee: "yes" });
  assert.equal(demand.points[0].verdict, "not allowed");
  assert.equal(demand.points[0].paragraph, "9");
  assert.equal(bankDemandAction().execute({ said: "Wear a hat" }).ok, false);
  const line = statementLineAction().execute({ text: "PMJJBY RENEWAL", direction: "out", amount: 436 });
  assert.match(line.canMean, /PMJJBY/);
  assert.equal(line.thisPaymentCoversDeathsUntil, undefined);
  assert.equal(statementLineAction().execute({ text: "UPI-TEA STALL", direction: "out", amount: 20 }).ok, false);
});

test("a scam checker may hear the amount, and still no private value", async () => {
  const { mayHear, overshared, readable } = await import("../js/trail.js");
  const said = "A caller wants a 5000 rupee fee from Meera";
  assert.deepEqual(overshared(said, [], { "your name": "Meera" }, mayHear("Asli ya Nakli's own assistant")), ["your name"]);
  assert.equal(overshared(said, [], {}, mayHear("Deepam Life's own assistant")).length, 1);
  assert.equal(readable("| Item | Next |\n| :--- | :--- |\n| Locker | Ask |"), "• Item. Next\n• Locker. Ask");
});

test("a demand for relatives' signatures is recognised however a family words it", () => {
  const heirs = (said) => checkBank(said, { nominee: "yes" }).points.some((p) => p.name === "Signatures from every heir");
  for (const said of ["The bank says all my brothers must sign", "all brothers and sisters have to sign", "my sisters should give their signature", "They want signatures from my brothers", "Every heir needs to sign the form", "saare bhai ke sign chahiye", "bhai aur behen dono ke dastakhat", "सभी भाइयों के हस्ताक्षर", "भाई के साइन चाहिए"]) assert.ok(heirs(said), said);
  for (const said of ["I must sign the claim form", "My brother went to the bank. They asked for a death certificate.", "They asked for a guarantor to sign", "My son will design a form", "Come to the home branch with my sister"]) assert.ok(!heirs(said), said);
});

test("everyday wording of a bank's demand is recognised, and ordinary sentences are not", () => {
  const names = (said) => checkBank(said, { nominee: "yes" }).points.map((p) => p.id).join();
  for (const [said, id] of [["Come back after two months", "wait"], ["It takes forty five working days", "wait"], ["Teen mahine lagenge", "wait"], ["दो महीने लगेंगे", "wait"], ["They refused to give a receipt", "receipt"], ["Go to court first", "succession"], ["Pehle court jao", "succession"], ["Bring two people as security", "surety"]]) assert.equal(names(said), id, said);
  for (const said of ["He died two months ago", "He died 2 months ago", "Papa do mahine pehle guzar gaye", "It takes two weeks", "Give me one day", "We went to the bank", "The court is near the bank"]) assert.equal(names(said), "", said);
});
