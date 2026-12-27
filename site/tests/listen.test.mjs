import test from "node:test";
import assert from "node:assert/strict";
import { understand } from "../js/listen.js";

const TODAY = "2027-01-05";
const read = (s) => { const r = understand(s, TODAY); return [r.items.map((i) => `${i.type}:${i.label}${i.nominee === "unsure" ? "" : `(${i.nominee})`}`).join(" "), r.diedOn]; };

const CASES = [
  ["My father died last week. He had an account at Sahyadri Bank with no nominee, and a Nila Mobile number.", "bank:Sahyadri Bank(no) mobile:Nila Mobile", ""],
  ["My mother died on 20 December 2026. She had SBI, an LIC policy with me as nominee, PF and a Jio number.", "bank:State Bank of India insurance:LIC(yes) epf: mobile:Jio", "2026-12-20"],
  ["SBI Life policy and an SBI account without a nominee", "insurance:SBI Life bank:State Bank of India(no)", ""],
  ["He died yesterday. Bank account, life insurance, phone, Aadhaar and PAN card.", "bank: insurance: mobile: aadhaar: tax:", "2027-01-04"],
  ["She passed away on Dec 28th. HDFC Bank and HDFC Life.", "bank:HDFC Bank insurance:HDFC Life", "2026-12-28"],
  ["died 03/01/2027, had airtel", "mobile:Airtel", "2027-01-03"],
  ["पिताजी का SBI में खाता था, नॉमिनी नहीं है, और जियो नंबर", "bank:State Bank of India(no) mobile:Jio", ""],
  ["He had a bank account but no insurance", "bank:", ""],
  ["I am not sure if there is a nominee at Canara Bank", "bank:Canara Bank", ""],
  ["He may have died because of work. We live in Panvel.", "", ""],
  ["We closed his Jio number yesterday", "mobile:Jio", ""],
  ["died on 31 February 2026", "", ""],
  ["Bank of India and Union Bank of India", "bank:Bank of India bank:Union Bank of India", ""],
];
for (const [sentence, items, date] of CASES) test(`reads: ${sentence}`, () => assert.deepEqual(read(sentence), [items, date]));
