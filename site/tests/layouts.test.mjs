// Imitation statements in the column layouts that Indian banks use. All the data is made up.
// Each layout is drawn as positioned words, as PDF.js would give them, then read back and compared.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fromWords, readDate } from "../statement/read-statement.js";
import { openStatement, readText, StatementError } from "../statement/open-file.js";

const MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const two = (n) => String(n).padStart(2, "0");
const DATES = {
  "d/m/y": (d) => `${two(d.d)}/${two(d.m)}/${d.y}`, "d/m/yy": (d) => `${two(d.d)}/${two(d.m)}/${d.y % 100}`, "d-m-y": (d) => `${two(d.d)}-${two(d.m)}-${d.y}`, "d.m.y": (d) => `${two(d.d)}.${two(d.m)}.${d.y}`,
  "d-Mon-y": (d) => `${two(d.d)}-${MON[d.m - 1]}-${d.y}`, "d-MON-yy": (d) => `${two(d.d)}-${MON[d.m - 1].toUpperCase()}-${d.y % 100}`, "d Mon y": (d) => `${d.d} ${MON[d.m - 1]} ${d.y}`, "d Mon yy": (d) => `${two(d.d)} ${MON[d.m - 1]} ${d.y % 100}`, "Mon d, y": (d) => `${MON[d.m - 1]} ${two(d.d)}, ${d.y}`,
};
const indian = (n) => { const [w, f] = Math.abs(n).toFixed(2).split("."); return `${w.replace(/(\d)(?=(\d\d)+\d$)/g, "$1,")}.${f}`; };
const western = (n) => Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2 });
const NARRATIONS = [
  "UPI/DR/{r}/RAMU STORES/EXBK/ramu@okbank/Payment from phone", "UPI-KAVERI TRADERS-KAVERI@OKBANK-EXBK0000001-{r}-RENT", "NEFT CR-EXBK0000001-NILA MILLS LTD-SALARY-{r}", "ATM WDL 0123 MG ROAD BENGALURU", "BY SALARY NILA MILLS", "TO LOCKER RENT 26-27", "PMJJBY RENEWAL 2026-27",
  "ACH D- LIC OF INDIA-{r}", "INT.PD:01-04-2026 TO 30-06-2026", "IMPS/P2A/{r}/A PERSON/EXBK/05-04-2026 LOAN", "ACH C- SAMPLE STEEL LTD-DIV 2026-{r}", "Consolidated Charges for A/c incl GST 18%", "CHQ PAID-MICR CTS-MEERA SAMPLE", "POS 416021XXXXXX1234 SAMPLE MART 500.00", "BIL/ONL/{r}/ELECTRICITY BOARD", "FD THROUGH NET 50500012345678", "REVERSAL-UPI-{r}",
];
const INWARD = /CR-|BY SAL|INT\.PD|ACH C|REVERSAL/;

// Columns are [heading, kind, x, "r" for right-aligned]. "|" starts a new line inside a heading.
const LAYOUTS = {
  "Union Bank app": { date: "d/m/y", wrap: 36, at: "middle", plain: true, cols: [["S.No", "number", 30], ["Date", "date", 60], ["Transaction Id", "ref", 125], ["Remarks", "text", 200], ["Amount(Rs.)", "amount (Dr)", 440], ["Balance(Rs.)", "balance (Cr)", 510]] },
  "PNB, narration last": { date: "d/m/y", wrap: 30, at: "middle", cols: [["Transaction Date", "date", 30], ["Cheque Number", "ref", 110], ["Withdrawal", "debit", 240, "r"], ["Deposit", "credit", 310, "r"], ["Balance", "balance Cr.", 390, "r"], ["Narration", "text", 400]] },
  "PNB branch": { date: "d/m/y", wrap: 26, cols: [["Txn No.", "other", 30], ["Txn Date", "date", 90], ["Description", "text", 150], ["Branch Name", "other", 290], ["Cheque No.", "ref", 350], ["Dr Amount", "debit", 455, "r"], ["Cr Amount", "credit", 510, "r"], ["Balance", "balance Cr", 575, "r"]] },
  "Canara, time and cheque lines": { date: "d-m-y", wrap: 44, at: "middle", time: "below", extra: "Chq: {r}", opening: "Opening Balance", cols: [["Date", "date", 35], ["Particulars", "text", 120], ["Deposits", "credit", 400, "r"], ["Withdrawals", "debit", 475, "r"], ["Balance", "balance", 560, "r"]] },
  "Canara net banking": { date: "d Mon y", wrap: 28, cols: [["Txn Date", "date", 25], ["Value|Date", "value date", 85], ["Cheque|No.", "ref", 145], ["Description", "text", 205], ["Branch|Code", "other", 350], ["Debit", "debit", 440, "r"], ["Credit", "credit", 500, "r"], ["Balance", "balance", 570, "r"]] },
  "IDFC FIRST": { date: "d Mon yy", wrap: 27, time: "beside", cols: [["Date and Time", "date", 30], ["Value Date", "value date", 105], ["Transaction Details", "text", 165], ["Ref/Cheque No.", "ref", 318], ["Withdrawals (INR)", "debit", 455, "r"], ["Deposits (INR)", "credit", 520, "r"], ["Balance (INR)", "balanceCR", 590, "r"]] },
  "Axis": { date: "d-m-y", wrap: 44, opening: "OPENING BALANCE", total: "TRANSACTION TOTAL", cols: [["Tran Date", "date", 30], ["Chq No", "ref", 90], ["Particulars", "text", 150], ["Debit", "debit", 400, "r"], ["Credit", "credit", 465, "r"], ["Balance", "balance", 535, "r"], ["Init.|Br", "other", 550]] },
  "ICICI, one date for the day": { date: "d-m-y", wrap: 46, dayOnce: true, opening: "B/F", total: "Total:", cols: [["DATE", "date", 30], ["MODE**", "other", 90], ["PARTICULARS", "text", 140], ["DEPOSITS", "credit", 430, "r"], ["WITHDRAWALS", "debit", 500, "r"], ["BALANCE", "balance", 570, "r"]] },
  "ICICI net banking": { date: "d/m/y", wrap: 26, at: "middle", plain: true, cols: [["S No.", "number", 25], ["Value Date", "value date", 55], ["Transaction|Date", "date", 110], ["Cheque Number", "ref", 170], ["Transaction Remarks", "text", 240], ["Withdrawal|Amount (INR )", "debit", 445, "r"], ["Deposit|Amount (INR )", "credit", 515, "r"], ["Balance|(INR )", "balance", 580, "r"]] },
  "ICICI, dates with dots": { date: "d.m.y", wrap: 26, size: 6, cols: [["S No.", "number", 25], ["Transaction Date", "date", 55], ["Cheque Number", "ref", 135], ["Transaction Remarks", "text", 210], ["Withdrawal Amount (INR)", "debit", 420, "r"], ["Deposit Amount (INR)", "credit", 505, "r"], ["Balance (INR)", "balance", 575, "r"]] },
  "Federal": { date: "d-MON-yy", wrap: 26, opening: "Opening Balance", total: "GRAND TOTAL", cols: [["Date", "date", 20], ["Value Date", "value date", 72], ["Particulars", "text", 128], ["Tran|Type", "other", 270], ["Tran ID", "other", 300], ["Cheque|Details", "ref", 350], ["Withdrawals", "debit", 450, "r"], ["Deposits", "credit", 505, "r"], ["Balance", "balance", 560, "r"], ["DR/CR", "balance side", 568]] },
  "Kotak, older": { date: "d-m-y", wrap: 40, cols: [["Date", "date", 30], ["Narration", "text", 90], ["Chq/Ref No", "ref", 310], ["Withdrawal (Dr)/|Deposit (Cr)", "amount (Dr)", 480, "r"], ["Balance", "balance (Cr)", 560, "r"]] },
  "Kotak, newer": { date: "d Mon y", wrap: 36, opening: "Opening Balance", cols: [["#", "number", 30], ["Date", "date", 50], ["Description", "text", 115], ["Chq/Ref. No.", "ref", 310], ["Withdrawal (Dr.)", "debit", 455, "r"], ["Deposit (Cr.)", "credit", 515, "r"], ["Balance", "balance", 575, "r"]] },
  "Kotak, two Dr/Cr columns": { date: "d-m-y", wrap: 28, cols: [["Sl. No.", "number", 25], ["Transaction Date", "date", 60], ["Value Date", "value date", 135], ["Description", "text", 190], ["Chq / Ref No.", "ref", 345], ["Amount", "amount", 450, "r"], ["Dr / Cr", "side", 460], ["Balance", "balance", 545, "r"], ["Dr / Cr", "balance side", 555]] },
  "Indian Bank": { date: "d Mon y", wrap: 44, dash: true, cols: [["Date", "date", 35], ["Transaction Details", "text", 100], ["Debits", "INR debit", 390, "r"], ["Credits", "INR credit", 470, "r"], ["Balance", "INR balance", 560, "r"]] },
  "Bank of Baroda": { date: "d-m-y", wrap: 38, opening: "Opening Balance", cols: [["DATE", "date", 30], ["NARRATION", "text", 95], ["CHQ.NO.", "ref", 300], ["WITHDRAWAL (DR)", "debit", 430, "r"], ["DEPOSIT (CR)", "credit", 500, "r"], ["BALANCE (INR)", "balanceCr", 580, "r"]] },
  "Bank of Baroda, newer": { date: "d-m-y", wrap: 28, at: "middle", dash: true, cols: [["Serial|No", "number", 25], ["Transaction|Date", "date", 60], ["Value|Date", "value date", 120], ["Description", "text", 180], ["Cheque|Number", "ref", 330], ["Debit", "debit", 440, "r"], ["Credit", "credit", 505, "r"], ["Balance", "balance Cr", 580, "r"]] },
  "Central Bank": { date: "d/m/y", wrap: 26, cols: [["Value Date", "value date", 30], ["Post Date", "date", 90], ["Branch|Code", "other", 150], ["Cheque|Number", "ref", 190], ["Account Description", "text", 250], ["Debit", "debit", 440, "r"], ["Credit", "credit", 505, "r"], ["Balance", "balance Cr", 580, "r"]] },
  "Bank of India": { date: "d-m-y", wrap: 42, at: "middle", cols: [["Sr No", "number", 30], ["Date", "date", 65], ["Remarks", "text", 130], ["Debit", "debit", 410, "r"], ["Credit", "credit", 490, "r"], ["Balance", "balance", 570, "r"]] },
  "HSBC, western commas": { date: "d Mon yy", wrap: 44, dayOnce: true, western: true, opening: "BALANCE BROUGHT FORWARD", cols: [["Date", "date", 40], ["Details", "text", 110], ["Withdrawals", "debit", 400, "r"], ["Deposits", "credit", 475, "r"], ["Balance", "balance", 555, "r"]] },
  "Standard Chartered": { date: "d Mon yy", wrap: 34, western: true, opening: "BALANCE FORWARD", cols: [["Date", "date", 30], ["Value|Date", "value date", 85], ["Description", "text", 140], ["Cheque", "ref", 330], ["Deposit", "credit", 430, "r"], ["Withdrawal", "debit", 500, "r"], ["Balance", "balance", 570, "r"]] },
  "Yes Bank": { date: "d-Mon-y", wrap: 24, size: 7, cols: [["Transaction|Date", "date", 30], ["Value Date", "value date", 90], ["Cheque No/Reference No", "ref", 150], ["Description", "text", 265], ["Withdrawals", "debit", 450, "r"], ["Deposits", "credit", 510, "r"], ["Running Balance", "balance", 588, "r"]] },
  "Indian Overseas Bank": { date: "d-MON-yy", wrap: 34, cols: [["DATE", "date", 30], ["CHQ NO", "ref", 90], ["NARATION", "text", 150], ["COD", "other", 330], ["DEBIT", "debit", 420, "r"], ["CREDIT", "credit", 490, "r"], ["BALANCE", "balance", 565, "r"]] },
  "SBI, newer": { date: "d/m/y", wrap: 36, at: "middle", dash: true, cols: [["Date", "date", 30], ["Details", "text", 95], ["Ref No/Cheque|No", "ref", 290], ["Debit", "debit", 420, "r"], ["Credit", "credit", 490, "r"], ["Balance", "balance", 570, "r"]] },
  "SBI, year on its own line": { date: "d Mon y", wrap: 28, splitDate: true, cols: [["Txn Date", "date", 25], ["Value|Date", "value date", 80], ["Description", "text", 135], ["Ref No./Cheque|No.", "ref", 290], ["Branch|Code", "other", 365], ["Debit", "debit", 455, "r"], ["Credit", "credit", 515, "r"], ["Balance", "balance", 580, "r"]] },
  "SBI passbook": { date: "d/m/yy", wrap: 32, opening: "BROUGHT FORWARD", total: "CLOSING BALANCE", cols: [["Post Date", "date", 25], ["Value Date", "value date", 80], ["Description", "text", 135], ["Cheque|No/Reference", "ref", 310], ["Debit", "debit", 440, "r"], ["Credit", "credit", 505, "r"], ["Balance", "balanceCR", 580, "r"]] },
  "DBS": { date: "d-Mon-y", wrap: 44, cols: [["Date", "date", 35], ["Details of transaction", "text", 105], ["Debit (₹)", "debit", 410, "r"], ["Credit (₹)", "credit", 485, "r"], ["Balance (₹)", "balance", 565, "r"]] },
  "payments bank, + and -": { date: "d Mon y", wrap: 44, time: "below", cols: [["DATE & TIME", "date", 35], ["TRANSACTION DETAILS", "text", 130], ["AMOUNT", "- Rs. amount", 450, "r"], ["AVAILABLE BALANCE", "Rs. balance", 565, "r"]] },
  "South Indian Bank": { date: "d-m-y", wrap: 36, opening: "B/F", total: "Page Total", cols: [["DATE", "date", 30], ["PARTICULARS", "text", 90], ["CHQ.NO.", "ref", 300], ["WITHDRAWALS", "debit", 420, "r"], ["DEPOSITS", "credit", 490, "r"], ["BALANCE", "balanceCr", 575, "r"]] },
  "AU": { date: "d Mon y", wrap: 28, dash: true, cols: [["Trans|Date", "date", 30], ["Value|Date", "value date", 90], ["Description/Narration", "text", 150], ["Chq./Ref. No.", "ref", 310], ["Debit (₹)", "debit", 435, "r"], ["Credit (₹)", "credit", 500, "r"], ["Balance (₹)", "balance", 575, "r"]] },
  "IndusInd": { date: "d Mon y", wrap: 40, dash: true, cols: [["Date", "date", 35], ["Type", "other", 100], ["Description", "text", 150], ["Debit", "debit", 420, "r"], ["Credit", "credit", 490, "r"], ["Balance", "balance", 570, "r"]] },
  "Bandhan, month first": { date: "Mon d, y", wrap: 34, at: "middle", cols: [["Transaction Date", "date", 25], ["Value Date", "value date", 100], ["Description", "text", 160], ["Amount", "INR amount", 420, "r"], ["Dr / Cr", "side", 440], ["Balance", "INR balance", 560, "r"]] },
  "IDBI, newest first": { date: "d/m/y", wrap: 26, at: "middle", newest: true, cols: [["Srl", "number", 25], ["Txn Date", "date", 50], ["Value Date", "value date", 105], ["Description", "text", 160], ["Cheque No", "ref", 310], ["CR/DR", "side", 365], ["CCY", "other", 400], ["Amount (INR)", "amount", 490, "r"], ["Balance (INR)", "balance", 575, "r"]] },
  "overdrawn account": { date: "d-m-y", wrap: 34, at: "bottom", overdrawn: true, cols: [["Tran Date", "date", 30], ["Particulars", "text", 100], ["Instrument|No.", "ref", 300], ["Debit", "debit", 420, "r"], ["Credit", "credit", 490, "r"], ["Balance", "balanceCr", 575, "r"]] },
  "post office": { date: "d-Mon-y", wrap: 42, cols: [["Tran. Date", "date", 35], ["Particulars", "text", 110], ["Deposit", "credit", 390, "r"], ["Withdrawal", "debit", 470, "r"], ["Balance", "balance", 560, "r"]] },
};

/** The same seed gives the same statement, so a failure can be repeated. */
function random(seed) { let s = seed; return (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor((s / 2 ** 32) * n); }; }

function transactions(seed, overdrawn) {
  const pick = random(seed), rows = [];
  let day = Date.UTC(2026, 3, 1), balance = overdrawn ? -50000 : 2000 + pick(900000);
  const opening = balance;
  for (let i = 1; i <= 46; i++) {
    day += [0, 0, 1, 1, 2, 5][pick(6)] * 86400000;
    let text = NARRATIONS[pick(NARRATIONS.length)];
    const amount = [43600, 2000, 1000000, 100 + pick(9000000), 100 + pick(200000)][pick(5)] / 100;
    if (!INWARD.test(text) && !overdrawn && balance < amount) text = NARRATIONS[2];
    const inward = INWARD.test(text), r = String(100000000000 + pick(899999999999)), when = new Date(day);
    balance = Math.round((balance + (inward ? amount : -amount)) * 100) / 100;
    rows.push({ i, when: { d: when.getUTCDate(), m: when.getUTCMonth() + 1, y: when.getUTCFullYear() }, date: when.toISOString().slice(0, 10), text: text.replace("{r}", r), ref: ["", r, r.slice(0, 6)][pick(3)], debit: inward ? 0 : amount, credit: inward ? amount : 0, balance });
  }
  return { opening, rows };
}

function cell(kind, t, l) {
  const money = l.western ? western : l.plain ? (n) => Math.abs(n).toFixed(2) : indian;
  const amount = t.debit || t.credit, side = t.debit ? "Dr" : "Cr", owes = t.balance < 0 ? "Dr" : "Cr", minus = t.balance < 0 ? "-" : "", none = l.dash ? "-" : "";
  switch (kind) {
    case "date": case "value date": return DATES[l.date](t.when);
    case "number": return String(t.i);
    case "other": return "0142";
    case "ref": return t.ref || none;
    case "debit": return t.debit ? money(amount) : none;
    case "credit": return t.credit ? money(amount) : none;
    case "INR debit": return t.debit ? `INR ${money(amount)}` : "-";
    case "INR credit": return t.credit ? `INR ${money(amount)}` : "-";
    case "amount": return money(amount);
    case "INR amount": return `INR${money(amount)}`;
    case "amount (Dr)": return `${money(amount)} (${side})`;
    case "- Rs. amount": return `${t.debit ? "-" : "+"} Rs.${money(amount)}`;
    case "side": return side;
    case "balance side": return owes;
    case "balance": return minus + money(t.balance);
    case "INR balance": return `INR ${money(t.balance)}`;
    case "Rs. balance": return `Rs.${money(t.balance)}`;
    default: return kind.replace(/balance/, money(t.balance)).replace(/CR/, owes.toUpperCase()).replace(/Cr/, owes);
  }
}

function wrap(text, width) {
  const lines = [""];
  for (const word of text.split(" ")) {
    let rest = word;
    if (lines.at(-1) && lines.at(-1).length + 1 + rest.length > width) lines.push("");
    if (lines.at(-1)) lines[lines.length - 1] += " ";
    while (lines.at(-1).length + rest.length > width) { const room = width - lines.at(-1).length; lines[lines.length - 1] += rest.slice(0, room); rest = rest.slice(room); lines.push(""); }
    lines[lines.length - 1] += rest;
  }
  return lines;
}

/** @param {boolean} single  Some PDFs place every word on its own; others place a whole cell at once. */
function draw(l, seed, single) {
  const { opening, rows } = transactions(seed, l.overdrawn), words = [], size = l.size ?? 7.5;
  let page = 1, y = 40;
  const wide = (s) => [...s].reduce((n, c) => n + (/[.,:;'il|\/ -]/.test(c) ? 0.28 : /[A-Z@%&]/.test(c) ? 0.68 : 0.55), 0) * size;
  const put = (x, right, s, dy = 0) => {
    if (!s) return;
    let from = right ? x - wide(s) : x;
    if (!single) { words.push({ page, x: from, y: y + dy, w: wide(s), s }); return; }
    for (const w of s.split(" ")) { if (w) words.push({ page, x: from, y: y + dy, w: wide(w), s: w }); from += wide(`${w} `); }
  };
  const head = () => {
    const tall = Math.max(...l.cols.map(([h]) => h.split("|").length));
    for (const [h, , x, right] of l.cols) h.split("|").forEach((part, i) => put(x, right, part, i * 9));
    y += tall * 9 + 5;
  };
  const marker = (label, balance) => {
    for (const [, kind, x, right] of l.cols) { if (kind === "text") put(x, right, label); if (/balance/.test(kind) && kind !== "balance side") put(x, right, cell(kind, { ...rows[0], balance }, l)); }
    y += 14;
  };
  for (const line of ["SAMPLE BANK LIMITED", "Account Name : MRS LEELA SAMPLE   IFSC : SAMP0000142", "Nomination : Registered", "Statement of account from 01/04/2026 to 30/06/2026", `Account No : 000111222333   Opening Balance : ${indian(opening)}`]) { put(30, "", line); y += 11; }
  y += 8; head();
  if (l.opening) marker(l.opening, opening);
  let before = "";
  for (const t of l.newest ? [...rows].reverse() : rows) {
    const lines = wrap(t.text, l.wrap);
    if (l.extra) lines.push(l.extra.replace("{r}", t.ref || "0"));
    const tall = Math.max(lines.length, l.time === "below" || l.splitDate ? 2 : 1) * 9;
    if (y + tall > 790) { y = 812; put(280, "", `Page ${page}`); page += 1; y = 40; head(); }
    const at = (l.at === "middle" ? (lines.length - 1) >> 1 : l.at === "bottom" ? lines.length - 1 : 0) * 9;
    for (const [, kind, x, right] of l.cols) {
      if (kind === "text") { lines.forEach((s, i) => put(x, right, s, i * 9)); continue; }
      if (kind === "date" && l.dayOnce && t.date === before) continue;
      const s = cell(kind, t, l);
      if (/date/.test(kind) && l.splitDate) { const cut = s.lastIndexOf(" "); put(x, right, s.slice(0, cut), at); put(x, right, s.slice(cut + 1), at + 9); continue; }
      put(x, right, kind === "date" && l.time === "beside" ? `${s} 14:05` : s, at);
      if (kind === "date" && l.time === "below") put(x, right, "14:05:33", at + 9);
    }
    before = t.date; y += tall + (l.gap ?? 5);
  }
  if (l.total) marker(l.total, rows.at(-1).balance);
  y += 10; put(30, "", `This is a computer generated statement. Generated on 01/07/2026. Closing balance ${indian(rows.at(-1).balance)}`);
  const lines = [["Account Name", "MRS LEELA SAMPLE"], l.cols.map(([h]) => h.replace("|", " ")), ...(l.newest ? [...rows].reverse() : rows).map((t) => l.cols.map(([, kind]) => (kind === "text" ? t.text : cell(kind, t, l))))];
  return { rows, words, csv: lines.map((cells) => cells.map((c) => `"${c}"`).join(",")).join("\n") };
}

const squash = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** What a person gets who copies the PDF's text and pastes it. */
function pasted(words) {
  const lines = new Map();
  for (const w of [...words].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x)) lines.set(`${w.page}/${w.y}`, [...(lines.get(`${w.page}/${w.y}`) ?? []), w.s]);
  return [...lines.values()].map((l) => l.join(" ")).join("\n");
}
const sums = (r) => `${r.date} -${r.debit} +${r.credit} =${r.balance}`;

function check(got, want) {
  assert.ok(got, "nothing was read");
  assert.deepEqual(got.rows.map(sums), want.map(sums));
  got.rows.forEach((r, i) => assert.ok(squash(r.text).includes(squash(want[i].text)), `row ${i + 1}: "${r.text}" should hold "${want[i].text}"`));
}

for (const [name, l] of Object.entries(LAYOUTS)) {
  for (const single of [false, true]) test(`PDF in the style of ${name}, ${single ? "word by word" : "cell by cell"}`, () => { for (const seed of [1, 2, 3]) { const { rows, words } = draw(l, seed, single); check(fromWords(words), rows); } });
  test(`CSV in the style of ${name}`, () => { const { rows, csv } = draw(l, 1, false); check(readText(csv), rows); });
}

// Rows with no extra space between them: every sum must be right, and nearly every description whole.
test("PDFs with tight rows", () => {
  let whole = 0, all = 0;
  for (const [name, l] of Object.entries(LAYOUTS)) for (const seed of [1, 2]) {
    const { rows, words } = draw({ ...l, gap: 0 }, seed, true), got = fromWords(words);
    assert.deepEqual(got.rows.map(sums), rows.map(sums), name);
    got.rows.forEach((r, i) => { all += 1; if (squash(r.text).includes(squash(rows[i].text))) whole += 1; });
  }
  assert.ok(whole >= all * 0.98, `${whole} of ${all} descriptions are whole`);
});

// Pasted text has lost its columns, so a few rows can be missed. The balances still prove the rest.
test("text pasted from a PDF", () => {
  let good = 0, all = 0;
  for (const l of Object.values(LAYOUTS)) for (const seed of [1, 2]) {
    const { rows, words } = draw(l, seed, true), got = new Set(readText(pasted(words)).rows.map(sums));
    for (const r of rows) { all += 1; if (got.has(sums(r))) good += 1; }
  }
  assert.ok(good >= all * 0.98, `${good} of ${all} rows are right`);
});

test("a sum is not a date, and a row number is not a day", () => {
  assert.deepEqual(["136.48", "99.68", "12.05", "1 02-04-2026", "Apr 5, 2026", "5 Apr 2026 14:05"].map(readDate), ["", "", "", "", "2026-04-05", "2026-04-05"]);
});

test("old Excel files are read, with their dates and long numbers; locked or damaged ones say so", async () => {
  const open = (bytes) => openStatement(new File([bytes], "s.xls"));
  const file = readFileSync(new URL("./old-excel.xls", import.meta.url));
  assert.deepEqual((await open(file)).rows.map((r) => [sums(r), r.text]), [["2026-05-28 -436 +0 =9564.12", "PMJJBY RENEWAL 412345678901"], ["2026-06-01 -0 +20000 =29564.12", "NEFT SALARY NILA MILLS 0"], ["2026-06-05 -1500.1 +0 =28064.02", "LOCKER RENT 26 0"]]);
  await assert.rejects(open(file.subarray(0, 700)), StatementError);
  await assert.rejects(open(Uint8Array.from(file, (b, i) => (i < 8 ? b : (i * 7919) & 255))), StatementError);
});
