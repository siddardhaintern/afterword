import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Reader, words } from "../js/reader.js";
import { properName, understandWith } from "../js/listen.js";

const at = (path) => new URL(path, import.meta.url);
const bytes = (name) => { const b = readFileSync(at(`../${name}`)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const reader = Reader.panel([bytes("reader-a.bin"), bytes("reader-b.bin")]);
const banks = JSON.parse(readFileSync(at("../banks.json"), "utf8"));
const read = (s) => understandWith(reader, banks, s, "2027-01-05");
const line = (s) => read(s).items.map((i) => `${i.type}:${i.label}${i.nominee === "unsure" ? "" : `(${i.nominee})`}`).join(" ");

test("the reader handles the sentences the site suggests", () => {
  assert.equal(line("My father died last week. He had an account at Sahyadri Bank with no nominee, and a Nila Mobile number."), "bank:Sahyadri Bank(no) mobile:Nila Mobile");
  assert.equal(line("My father died on 20 December. He had a bank account with no nominee, life insurance, PF and a phone in his name.").replace(/:[^ (]*/g, ""), "bank(no) insurance epf mobile");
  assert.equal(line("SBI Life policy and an SBI account without a nominee"), "insurance:SBI Life bank:State Bank of India(no)");
  assert.equal(line("पिताजी का SBI में खाता था, नॉमिनी नहीं है, और जियो नंबर"), "bank:State Bank of India(no) mobile:Jio");
});

test("odd input is safe", () => {
  for (const s of ["", " ", ".", "😀😀", "a".repeat(5000), "bank ".repeat(2000), "<script>alert(1)</script>"]) assert.ok(Array.isArray(read(s).items));
  assert.equal(words("J&K Bank").length, 4);
});

test("spellings are corrected only when one bank is clearly meant", () => {
  assert.equal(properName("bank", "hdcf bank", banks), "HDFC Bank");
  assert.equal(properName("bank", "Karur Vysya", banks), "Karur Vysya Bank");
  assert.equal(properName("bank", "Xyz Nagrik Bank", banks), "Xyz Nagrik Bank");
  assert.equal(properName("bank", "his bank account", banks), "");
});

test("a co-operative bank is recognised, because its rules differ", () => {
  assert.equal(read("She had an account in Cosmos Bank").items[0].cooperative, true);
  assert.equal(read("She had an account in Canara Bank").items[0].cooperative, undefined);
});

test("no nominee is ever inferred from a text that mentions none", () => {
  for (const s of ["Ghar ka loan chal raha hai, khata Axis me hai", "my mother and me, SBI account and LIC policy"]) assert.ok(read(s).items.every((i) => i.nominee === "unsure"));
});

// The exams live in the repository, not on the site.
for (const [name, least] of [["exam-practice", 0.95], ["exam-1", 0.9], ["exam-2", 0.9], ["exam-3", 0.85]]) {
  const exam = at(`../../training/${name}.txt`);
  test(`the reader still passes ${name}`, { skip: !existsSync(exam) }, () => {
    let right = 0, all = 0;
    for (const row of readFileSync(exam, "utf8").trim().split(/\r?\n/)) {
      const [sentence, answer = ""] = row.split("|").map((x) => x.trim());
      const want = [...answer.matchAll(/(bank|insurance|mobile|epf|tax|aadhaar):/g)].map((m) => m[1]).sort().join();
      all += 1;
      right += read(sentence).items.map((i) => i.type).sort().join() === want;
    }
    assert.ok(right / all >= least, `${right} of ${all} sentences had the right kinds of organisation`);
  });
}
