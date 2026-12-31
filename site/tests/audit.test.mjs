// The cases from Ahmed Sharaf's review of 31 December 2026 (issue 1), kept so they stay fixed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkBank } from "../js/bank-says.js";
import { bankDemandAction, statementLineAction } from "../js/money-actions.js";
import { findMoney } from "../statement/find-money.js";

const line = (more) => statementLineAction().execute({ text: "PMJJBY RENEWAL", direction: "out", ...more });
const bank = (said) => checkBank(said, { nominee: "yes" });
const ids = (said) => bank(said).points.map((p) => p.id).join();
const row = (date, text, debit = 0, credit = 0) => ({ date, text, debit, credit, balance: null });

test("a line without real money or a real date never gives a benefit or a period of cover", () => {
  for (const amount of [0, -436, NaN, Infinity, null, "436"]) assert.equal(line({ amount, date: "2026-06-01" }).ok, false, String(amount));
  assert.equal(line({ amount: 1, date: "2026-06-01" }).ok, false);
  const words = line({ date: "2026-06-01" });
  assert.match(words.missing, /amount/i);
  assert.equal(words.schemePays ?? words.coverYearWouldEnd, undefined);
  for (const date of [undefined, "2026-02-31", "2026-13-01", "soon"]) {
    const dateless = line({ amount: 436, date });
    assert.match(dateless.missing, /date/i, String(date));
    assert.equal(dateless.coverYearWouldEnd, undefined);
  }
  const whole = line({ amount: 436, date: "2026-06-01" });
  assert.equal(whole.coverYearWouldEnd, "2027-05-31");
  assert.match(whole.caution, /not proof/);
  assert.equal(statementLineAction().execute({ text: "PMJJBY REVERSAL", direction: "out", amount: 436 }).ok, false);
});

test("a premium that came back is not cover, and a second payment still is", () => {
  const cover = (...rows) => findMoney(rows).finds.filter((f) => f.kind === "pmjjby").map((f) => [f.state, f.times]);
  const paid = row("2026-05-28", "PMJJBY RENEWAL", 436), back = row("2026-05-29", "REV PMJJBY RENEWAL", 0, 436);
  assert.deepEqual(cover(paid), [["strong", 1]]);
  assert.deepEqual(cover(paid, back), []);
  assert.deepEqual(cover(paid, paid, back), [["strong", 1]]);
  assert.deepEqual(cover(paid, back, row("2026-06-02", "PMJJBY RENEWAL", 436)), [["strong", 1]]);
  assert.deepEqual(cover(row("2026-05-28", "PMJJBY RENEWAL", 1)), []);
});

test("opposite statements about a penalty do not give the same answer", () => {
  const verdict = (said) => bank(said).points.find((p) => p.id === "penalty")?.verdict ?? "none";
  for (const said of ["The bank charged a penalty for premature FD closure.", "The bank refuses to waive the penalty for premature FD closure.", "They won't close the FD without a penalty", "The FD cannot be closed before maturity"]) assert.equal(verdict(said), "no", said);
  for (const said of ["The bank may charge a penalty for premature FD closure.", "The bank says a penalty may apply, but has not charged it."]) assert.equal(verdict(said), "depends", said);
  for (const said of ["The bank did not charge any penalty for premature FD closure.", "The bank will not charge a penalty for premature FD closure.", "The bank waived the penalty for premature FD closure.", "No penalty was charged", "The bank refunded the penalty", "They closed the FD without any penalty"]) assert.equal(verdict(said), "none", said);
});

test("a paper the bank did not ask for is not a demand, and a double negative is", () => {
  for (const said of ["The bank did not ask for a succession certificate", "They never asked for a guarantor", "The manager waived the indemnity bond", "They will settle without asking for a surety"]) assert.equal(ids(said), "", said);
  for (const said of ["They will not settle without a succession certificate", "They did not ask for anything except a succession certificate", "They refused to waive the succession certificate"]) assert.equal(ids(said), "succession", said);
  assert.equal(ids("They did not ask for a surety, but they want a succession certificate"), "succession");
});

test("a PPF account does not hide a demand about another account, and gets no bank rules of its own", () => {
  for (const said of ["The bank asks for a succession certificate for a savings account and a PPF account.", "The bank asks for a succession certificate only for the savings account, not the PPF.", "The bank asks for a succession certificate for a PPF and a savings account."]) assert.equal(ids(said), "succession", said);
  for (const said of ["For the PPF they want a guarantor.", "The savings account is fine, but for the PPF they want a guarantor.", "They want a guarantor. It is a PPF account.", "He had a savings account. He also had a PPF. For that they want a guarantor."]) assert.equal(ids(said), "", said);
  assert.equal(ids("For the PPF they want a guarantor. For the savings account they want a succession certificate."), "succession");
  const mixed = bankDemandAction().execute({ said: "They want a guarantor for the savings account and the PPF", nominee: "yes" });
  assert.match(mixed.appliesTo, /PPF/);
  assert.equal(bankDemandAction().execute({ said: "They want a guarantor for the PPF" }).ok, false);
});

test("every page has a content policy that forbids inline scripts, and none holds one", () => {
  for (const page of ["index.html", "statement/index.html", "need-to-know/index.html", "desks/bank/index.html", "desks/insurer/index.html", "desks/phone/index.html"]) {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), "utf8");
    assert.match(html, /http-equiv="Content-Security-Policy" content="[^"]*script-src 'self';/, page);
    assert.match(html, /name="referrer" content="no-referrer"/, page);
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)|\son[a-z]+="/, page);
  }
});
