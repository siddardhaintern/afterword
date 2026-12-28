// Statement Reader. MIT licence. No dependencies. Works in browsers and Node.
// Turns a bank statement into rows: {date, text, debit, credit, balance}.
// It takes positioned words (from a PDF), table cells (CSV, Excel) or plain lines (pasted
// text, SMS). It checks its own reading: each balance must follow from the one before.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = /^\(?(?!\d{4}[-\/.])(\d{1,2})[\/\-. ]?(\d{1,2}|[A-Za-z]{3,9})[\/\-. ,]{0,2}(\d{4}|\d{2})(?!\d)|^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?!\d)/;

/** "05/04/26", "5 Apr 2026", "05-APR-26" or "2026-04-05" becomes "2026-04-05". Day comes before month. */
export function readDate(value) {
  const text = String(value ?? "").trim();
  const m = DATE.exec(text);
  if (!m) return "";
  let [d, mo, y] = m[4] ? [m[6], m[5], m[4]] : [m[1], m[2], m[3]];
  // Without separators, "12345678" is a reference number and not a date.
  if (!m[4] && /^\d{4,}/.test(text)) return "";
  if (/[a-z]/i.test(mo)) { const at = MONTHS.indexOf(mo.slice(0, 3).toLowerCase()); if (at < 0) return ""; mo = at + 1; }
  y = Number(y) < 100 ? 2000 + Number(y) : Number(y);
  d = Number(d); mo = Number(mo);
  if (mo > 12 && d <= 12) [d, mo] = [mo, d];
  if (d < 1 || d > 31 || mo < 1 || mo > 12 || y < 1990 || y > 2100) return "";
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const MONEY = /^[(\-+]?\s*(?:rs\.?|inr|₹)?\s*[-+]?\d[\d,]*(?:\.\d{1,2})?\s*\)?\s*(?:cr|dr)?\.?$/i;
const looksLikeMoney = (s) => MONEY.test(s.trim()) && (/[.,]\d/.test(s) || /rs|inr|₹|cr|dr/i.test(s) || s.trim().length <= 7);

/** "Rs. 1,23,456.78 Dr" becomes {value: 123456.78, side: "debit"}. */
export function readMoney(value) {
  if (typeof value === "number") return { value: Math.abs(value), side: value < 0 ? "debit" : "" };
  const text = String(value ?? "").trim();
  if (!text || !MONEY.test(text)) return null;
  const number = Number(text.replace(/[^\d.]/g, "").replace(/^\.+|\.+$/g, ""));
  if (!Number.isFinite(number)) return null;
  const side = /dr\.?$/i.test(text) || /^\(?\s*(?:rs\.?|inr|₹)?\s*-/i.test(text) || /^\(.*\)$/.test(text) ? "debit" : /cr\.?$/i.test(text) || /^\+/.test(text) ? "credit" : "";
  return { value: number, side };
}

const HEADINGS = [
  ["day", /^(value\s*(date|dt)|val\.?\s*(date|dt)|valuedate|.*posted date)$/i],
  ["skip", /^(time|s\.?\s*no\.?|sr\.?\s*no\.?|sl\.?\s*no\.?|no\.?|init\.?\s*br|branch( code| name)?|txn id|transaction id|tran id)$/i],
  ["ref", /^(ch(e)?q(ue)?|ref|instrument|utr|transaction ref)/i],
  ["date", /^(date|txn\.?\s*date|tran(s|saction)?\.?\s*date|post(ing)?\.?\s*date|entry date|transactiontimestamp|book(ing)? date)$/i],
  ["text", /(narration|description|particular|transaction details|details|remarks)/i],
  ["debit", /(debit|withdraw(al|n)?|paid out|\bdr\b(?!.*cr))/i],
  ["credit", /(credit|deposit|paid in|\bcr\b(?!.*dr))/i],
  ["balance", /balance/i],
  ["side", /^(cr\s*\/\s*dr|dr\s*\/\s*cr|dr\s*\|\s*cr|type|cr dr|dr cr)\.?$/i],
  ["amount", /(amount|transaction$)/i],
];
export function headingKind(text) {
  const t = String(text ?? "").replace(/\s+/g, " ").replace(/\((inr|rs\.?|₹)\)/i, "").trim();
  if (!t || t.length > 40) return "";
  if (/^(cr\s*[\/|]\s*dr|dr\s*[\/|]\s*cr)$/i.test(t)) return "side";
  return HEADINGS.find(([, re]) => re.test(t))?.[0] ?? "";
}
// "Value date" is the date only when a statement has no better one.
const settleDate = (kinds) => { const at = kinds.indexOf("day"); return kinds.includes("date") || at < 0 ? kinds : kinds.map((k, i) => (i === at ? "date" : k)); };
const isHeader = (kinds) => (kinds.has("date") || kinds.has("day")) && (kinds.has("balance") || kinds.has("debit") || kinds.has("credit") || kinds.has("amount")) && kinds.size >= 3;

function finish(raw, opening = null) {
  const rows = raw.filter((r) => r.date && (r.debit || r.credit || r.amount || r.balance !== null));
  // Newest first is common in downloads: turn it round.
  if (rows.length > 1 && rows[0].date > rows.at(-1).date) rows.reverse();
  let before = opening;
  for (const r of rows) {
    if (r.amount && !r.debit && !r.credit) {
      const move = before !== null && r.balance !== null ? r.balance - before : null;
      if (r.side) r[r.side] = r.amount;
      else if (move !== null && Math.abs(Math.abs(move) - r.amount) < 0.02) r[move < 0 ? "debit" : "credit"] = r.amount;
      else r[guessSide(r.text)] = r.amount;
    }
    if (r.balance !== null) before = r.balance;
  }
  let steps = 0, good = 0;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].balance === null || rows[i - 1].balance === null) continue;
    steps += 1;
    if (Math.abs(rows[i - 1].balance + (rows[i].credit || 0) - (rows[i].debit || 0) - rows[i].balance) < 0.05) good += 1;
  }
  return { rows: rows.map(({ date, text, debit, credit, balance }) => ({ date, text: text.replace(/\s+/g, " ").trim(), debit: debit || 0, credit: credit || 0, balance })), checked: steps, agree: good };
}
const guessSide = (text) => (/\b(credit(ed)?|deposit(ed)?|received|refund|by transfer|ach\s*c|nach\s*cr?|cr)\b|^by /i.test(text) ? "credit" : "debit");

/** Rows of cells, as in CSV or Excel. Lines above the header are kept as the top of the statement. */
export function fromTable(table) {
  const at = table.findIndex((cells) => isHeader(new Set(cells.map(headingKind).filter(Boolean))));
  if (at < 0) return null;
  const kinds = settleDate(table[at].map(headingKind));
  const col = (k) => kinds.indexOf(k);
  const dateCol = col("date"), textCol = col("text") >= 0 ? col("text") : kinds.indexOf("ref");
  const raw = [];
  for (const cells of table.slice(at + 1)) {
    const get = (k) => (col(k) >= 0 ? cells[col(k)] : "");
    const date = readDate(cells[dateCol]);
    const text = [cells[textCol], textCol !== col("ref") ? get("ref") : ""].filter(Boolean).join(" ");
    if (!date) { if (raw.length && String(cells[textCol] ?? "").trim() && !cells.some((c) => readMoney(c))) raw.at(-1).text += ` ${cells[textCol]}`; continue; }
    const money = (k) => readMoney(get(k));
    const amount = money("amount"), side = String(get("side")).trim();
    const balance = money("balance");
    raw.push({
      date, text, debit: money("debit")?.value || 0, credit: money("credit")?.value || 0,
      amount: amount?.value || 0, side: /^(dr|debit|d)\b/i.test(side) ? "debit" : /^(cr|credit|c)\b/i.test(side) ? "credit" : amount?.side || "",
      balance: balance ? (balance.side === "debit" ? -balance.value : balance.value) : null,
    });
  }
  return { ...finish(raw), top: table.slice(0, at).map((c) => c.join(" ")).join("\n") };
}

/** Split CSV or tab-separated text into cells. */
export function cellsFrom(text) {
  const first = text.split("\n").slice(0, 40);
  const count = (d) => Math.max(...first.map((l) => l.split(d).length));
  const delimiter = ["\t", ",", ";", "|"].reduce((a, b) => (count(b) > count(a) ? b : a));
  const table = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === delimiter) { table.at(-1).push(cell.trim()); cell = ""; }
    else if (c === "\n") { table.at(-1).push(cell.trim()); cell = ""; table.push([]); }
    else if (c !== "\r") cell += c;
  }
  table.at(-1).push(cell.trim());
  return table.filter((r) => r.some(Boolean));
}

const ANY_DATE = /(?<![\d\/.-])(\d{1,2}[\/\-. ](?:\d{1,2}|[A-Za-z]{3,9})[\/\-. ,]{1,2}\d{2,4}|\d{1,2}[A-Za-z]{3}\d{2,4}|\d{4}-\d{2}-\d{2})(?![\d\/])/;
const ANY_MONEY = /(?<![\w.\/-])(?:rs\.?\s*|inr\s*|₹\s*)?[-+]?(?:\d{1,3}(?:,\d{2,3})+|\d+)\.\d{1,2}(?:\s?(?:cr|dr)\b\.?)?(?![\d\/])|(?:rs\.?|inr|₹)\s*[\d,]+(?:\s?(?:cr|dr)\b)?/gi;

/** Plain lines: pasted statements and bank SMS. A row starts at each line that has a date. */
export function fromLines(lines) {
  const raw = [], top = [];
  for (const line of lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean)) {
    const when = ANY_DATE.exec(line);
    const sums = [...line.matchAll(ANY_MONEY)];
    const starts = when && when.index < 14;
    const sms = !starts && when && sums.length && /\b(debited|credited|debit|credit|a\/c|acct?)\b/i.test(line);
    if ((starts || sms) && readDate(when[0])) {
      let text = line;
      const values = sums.map((m) => ({ ...readMoney(m[0]), raw: m[0] }));
      for (const m of sums) text = text.replace(m[0], " ");
      if (starts) { text = text.replace(when[0], " ").trim(); const second = ANY_DATE.exec(text); if (second && second.index < 12) text = text.replace(second[0], " "); }
      const isBalance = sms ? (m) => /(bal(ance)?|bal is|avl|available)[^\d]{0,18}$/i.test(line.slice(0, line.indexOf(m.raw))) : (m, i) => i === values.length - 1 && values.length > 1;
      const balance = values.find(isBalance);
      const amount = values.find((v) => v !== balance && v.value > 0) ?? null;
      const side = sms ? (/debited|debit|spent|paid|withdrawn/i.test(line) ? "debit" : "credit") : amount?.side ?? "";
      raw.push({ date: readDate(when[0]), text, amount: amount?.value || 0, side, debit: 0, credit: 0, balance: balance ? (balance.side === "debit" ? -balance.value : balance.value) : null });
    } else if (raw.length && !/^(page|closing|opening|total|statement|\*|generated)/i.test(line) && line.length < 120) {
      const last = raw.at(-1);
      const extra = sums.map((m) => readMoney(m[0]));
      if (!last.amount && extra.length) { last.amount = extra[0].value; last.side = extra[0].side; if (extra.length > 1) last.balance = extra.at(-1).value; }
      if (last.text.length < 300) last.text += ` ${line.replace(ANY_MONEY, " ")}`;
    } else if (!raw.length) top.push(line);
  }
  const opening = /opening balance\D{0,12}([\d,]+\.\d{2})/i.exec(top.join(" "));
  return { ...finish(raw, opening ? readMoney(opening[1]).value : null), top: top.join("\n") };
}

const middle = (i) => i.x + i.w / 2;
const gapTo = (i, box) => Math.max(0, box.from - (i.x + i.w), i.x - box.to);

/** Words that sit within the same few points of height form one line. */
function linesOf(items, tolerance = 2.6) {
  const lines = [];
  for (const item of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = lines.at(-1);
    if (line && item.y - line.y <= tolerance) line.items.push(item); else lines.push({ y: item.y, items: [item] });
  }
  for (const l of lines) l.items.sort((a, b) => a.x - b.x);
  return lines;
}

/** Find the heading row. A heading may take two or three lines, so nearby lines are read together. */
function findHeader(lines) {
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].items.some((w) => headingKind(w.s))) continue;
    let best = null;
    for (let n = 1; n <= 3 && i + n <= lines.length; n++) {
      const part = lines.slice(i, i + n);
      if (part.at(-1).y - part[0].y > 30) break;
      const cells = [];
      for (const w of part.flatMap((l) => l.items)) {
        const over = cells.find((c) => gapTo(w, c) === 0 && c.y !== w.y);
        if (over) { over.s += ` ${w.s}`; over.from = Math.min(over.from, w.x); over.to = Math.max(over.to, w.x + w.w); over.y = w.y; } else cells.push({ s: w.s, from: w.x, to: w.x + w.w, y: w.y });
      }
      if (part.some((l) => l.items.some((w) => readDate(w.s)))) break;
      const cols = cells.map((c) => ({ ...c, kind: headingKind(c.s) || "skip" }));
      const kinds = new Set(cols.map((c) => c.kind));
      if (isHeader(kinds) && kinds.has("text")) if (!best || kinds.size > best.size) best = { cols, size: kinds.size, bottom: part.at(-1).y };
    }
    if (best) return best;
  }
  return null;
}

function columnsFor(header, items) {
  const kinds = settleDate(header.cols.map((c) => c.kind));
  const cols = header.cols.map((c, i) => ({ ...c, kind: kinds[i], head: { from: c.from, to: c.to } })).sort((a, b) => a.from - b.from);
  // Learn how wide each column really is from the words that clearly sit under one heading.
  for (const item of items) {
    const under = cols.filter((c) => gapTo(item, c.head) === 0);
    if (under.length !== 1) continue;
    under[0].from = Math.min(under[0].from, item.x);
    under[0].to = Math.max(under[0].to, item.x + item.w);
  }
  return cols;
}

function columnOf(item, cols) {
  const date = readDate(item.s), money = looksLikeMoney(item.s);
  let best = null, least = Infinity;
  // A watermark runs across the table. A real cell does not sit under three headings.
  if (!/\d/.test(item.s) && cols.filter((c) => gapTo(item, c.head) === 0).length >= 3) return null;
  for (const c of cols) {
    const isMoney = ["debit", "credit", "amount", "balance"].includes(c.kind);
    if (isMoney && !money && !/^[-–]?$/.test(item.s.trim())) continue;
    if (c.kind === "date" && !date) continue;
    if (c.kind === "side" && !/^(dr|cr|d|c|debit|credit)\.?$/i.test(item.s.trim())) continue;
    const d = gapTo(item, c) * 10 + Math.min(Math.abs(middle(item) - (c.head.from + c.head.to) / 2), Math.abs(item.x + item.w - c.head.to)) / 100;
    if (d < least) { least = d; best = c; }
  }
  return best;
}

/** Positioned words, {page, x, y, w, s}, with y growing down the page. */
export function fromWords(words) {
  const pages = [...new Set(words.map((w) => w.page))].map((p) => words.filter((w) => w.page === p && w.s.trim()));
  const raw = [], top = [];
  let header = null;
  for (const items of pages) {
    const lines = linesOf(items);
    const found = findHeader(lines);
    if (found) { if (!header) top.push(...lines.filter((l) => l.y < found.bottom).map((l) => l.items.map((w) => w.s).join(" "))); header = found; }
    if (!header) { top.push(...lines.map((l) => l.items.map((w) => w.s).join(" "))); continue; }
    const body = items.filter((w) => !found || w.y > found.bottom + 1);
    const cols = columnsFor(header, body);
    const anchors = [], loose = [];
    for (const line of linesOf(body)) {
      const cells = {};
      for (const w of line.items) {
        const c = columnOf(w, cols);
        if (!c || c.kind === "skip" || c.kind === "day") continue;
        cells[c.kind] = cells[c.kind] ? `${cells[c.kind]} ${w.s}` : w.s;
      }
      const date = readDate(cells.date);
      const paid = ["debit", "credit", "amount"].some((k) => readMoney(cells[k])?.value);
      const balance = readMoney(cells.balance);
      if ((date && (paid || balance)) || (paid && balance)) anchors.push({ y: line.y, date, cells, balance });
      else if (date) loose.push({ y: line.y, date, text: cells.text });
      else if (cells.text) loose.push({ y: line.y, text: cells.text });
    }
    const pitch = anchors.length > 1 ? Math.min(60, (anchors.at(-1).y - anchors[0].y) / (anchors.length - 1)) : 24;
    for (const l of loose) {
      let near = null;
      for (const a of anchors) if (!near || Math.abs(a.y - l.y) < Math.abs(near.y - l.y)) near = a;
      if (!near || Math.abs(near.y - l.y) > Math.max(30, pitch * 1.6)) continue;
      if (l.date && !near.date) near.date = l.date;
      if (l.text) (near.more ??= []).push(l);
    }
    for (const a of anchors) {
      const parts = [...(a.more ?? []), { y: a.y, text: a.cells.text ?? "" }].sort((p, q) => p.y - q.y);
      const value = (k) => readMoney(a.cells[k]);
      const amount = value("amount"), side = a.cells.side ?? "";
      raw.push({
        date: a.date || raw.at(-1)?.date || "", text: [...parts.map((p) => p.text), a.cells.ref ?? ""].join(" "),
        debit: value("debit")?.value || 0, credit: value("credit")?.value || 0, amount: amount?.value || 0,
        side: /^d/i.test(side) ? "debit" : /^c/i.test(side) ? "credit" : amount?.side || "",
        balance: a.balance ? (a.balance.side === "debit" ? -a.balance.value : a.balance.value) : null,
      });
    }
  }
  const byColumn = header ? { ...finish(raw), top: top.join("\n") } : null;
  if (byColumn && byColumn.rows.length && byColumn.agree >= byColumn.checked * 0.9) return byColumn;
  // Some PDFs hold each row as one long piece of text. Read those as lines, and keep the better reading.
  const byLine = fromLines(pages.flatMap((items) => linesOf(items).map((l) => l.items.map((w) => w.s).join(" "))));
  const score = (r) => (r ? r.rows.length * (r.checked ? r.agree / r.checked : 0.3) : -1);
  return score(byColumn) * 1.2 >= score(byLine) ? byColumn : byLine;
}

/** What the top of the statement says about the account. The name never leaves the page. */
export function aboutAccount(top) {
  const text = String(top ?? "").replace(/[ \t]+/g, " ");
  const nominee = /nomin(?:ation|ee)(?: name| details| status| registered)?\s*[:\-]?\s*([^\n]{1,40})/i.exec(text)?.[1] ?? "";
  const holder = /(?:account (?:holder(?:'s)? )?name\s*[:\-]?|customer name\s*[:\-]?|name of (?:the )?(?:account holder|customer)\s*[:\-]?|\bname\s*:)\s*([A-Za-z][A-Za-z .]{3,50})/i.exec(text)?.[1] ?? /\b(?:mr|mrs|ms|shri|smt)\.? +([A-Za-z][A-Za-z .]{3,40})/i.exec(text)?.[1] ?? "";
  return {
    ifsc: /\b([A-Z]{4}0[A-Z0-9]{6})\b/.exec(text)?.[1] ?? "",
    holder: holder.replace(/^(mr|mrs|ms|shri|smt)\.? /i, "").replace(/\b(ifsc|branch|account|address|customer|cif|nominee)\b.*$/i, "").replace(/\s+/g, " ").trim(),
    nominee: /not\s*(registered|available|given|made|updated)|^\W*(no|n|nil|none|na|n\/a)\b/i.test(nominee) ? "no" : /registered|^\W*(yes|y|available)\b/i.test(nominee) || /^[A-Za-z][a-z. ]{3,}/i.test(nominee) ? "yes" : "",
  };
}
