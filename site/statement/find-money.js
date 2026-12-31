// Money Finder, part of Statement Reader. MIT licence. No dependencies.
// Reads statement rows and says what the family may be able to claim, and why.
// Every find carries the rows that prove it. Nothing here is a promise that money is due.

const DAY = 86400000;
const at = (iso) => Date.parse(`${iso}T00:00:00Z`);
const shift = (iso, days) => new Date(at(iso) + days * DAY).toISOString().slice(0, 10);

/** Banks cut and join words freely, so company names are matched with the spaces taken out. */
const squeeze = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
const spaced = (s) => ` ${s.toUpperCase().replace(/[^A-Z0-9]+/g, " ")} `;

const LIFE = [
  ["LIC", /LICOFINDIA|LIFEINSURANCECORP|LICPREM|LICINDIA|LICNEW/, / LIC (?!HFL|HOUS|MF|MUTUAL|CARD|CSL)/],
  ["HDFC Life", /HDFCLIFE|HDFCSTANDARDLIFE|HDFCSL/], ["ICICI Prudential Life", /ICICIPRULIFE|ICICIPRUDENTIALLIFE|IPRULIFE|ICICIPRULI/], ["SBI Life", /SBILIFE/],
  ["Axis Max Life", /MAXLIFE/], ["Bajaj Life", /BAJAJALLIANZLIFE|BAJAJLIFE|BALICL?PREM/], ["Kotak Life", /KOTAKLIFE|KOTAKMAHINDRALIFE|KOTAKMAHINDRAOLD/],
  ["Tata AIA Life", /TATAAIA/], ["Aditya Birla Sun Life Insurance", /BIRLASUNLIFEINS|ABSLILIFE|ADITYABIRLASUNLIFEINS|\bABSLI/], ["PNB MetLife", /PNBMETLIFE|METLIFE/],
  ["Canara HSBC Life", /CANARAHSBC/], ["IndiaFirst Life", /INDIAFIRST/], ["Star Union Dai-ichi Life", /STARUNION|SUDLIFE/], ["IndusInd Nippon Life", /RELIANCENIPPONLIFE|INDUSINDNIPPON|RELIANCELIFE/],
  ["Shriram Life", /SHRIRAMLIFE/], ["Exide Life", /EXIDELIFE/], ["Bharti Life", /BHARTIAXALIFE|BHARTILIFE/], ["Aviva Life", /AVIVALIFE/], ["Ageas Federal Life", /AGEASFEDERAL|IDBIFEDERAL/],
  ["Edelweiss Life", /EDELWEISSTOKIO|EDELWEISSLIFE/], ["Generali Central Life", /FUTUREGENERALIINDIALIFE|FUTUREGENERALILIFE|GENERALICENTRALLIFE/], ["Bandhan Life", /BANDHANLIFE|AEGONLIFE/],
  ["Pramerica Life", /PRAMERICA/], ["Digit Life", /DIGITLIFE/], ["Acko Life", /ACKOLIFE/], ["Postal Life Insurance", /POSTALLIFE/, / PLI /],
];
const GENERAL = [
  ["Star Health", /STARHEALTH/], ["Niva Bupa", /NIVABUPA|MAXBUPA/], ["Care Health", /CAREHEALTH|RELIGAREHEALTH/], ["ManipalCigna", /MANIPALCIGNA|CIGNATTK/], ["Aditya Birla Health", /ADITYABIRLAHEALTH/],
  ["HDFC ERGO", /HDFCERGO/], ["ICICI Lombard", /ICICILOMBARD/], ["Bajaj General", /BAJAJALLIANZGEN|BAJAJGENERAL|BAGIC/], ["Tata AIG", /TATAAIG/], ["SBI General", /SBIGENERAL/], ["IFFCO Tokio", /IFFCOTOKIO/],
  ["Reliance General", /RELIANCEGENERAL|INDUSINDGENERALINS/], ["Chola MS", /CHOLAMS|CHOLAMANDALAMMS/], ["Royal Sundaram", /ROYALSUNDARAM/], ["Go Digit", /GODIGIT|DIGITGENERAL/], ["Acko", /ACKOGEN|ACKOTECH/],
  ["New India Assurance", /NEWINDIAASS/], ["National Insurance", /NATIONALINSUR|NATIONALINSURACNE/], ["Oriental Insurance", /ORIENTALINS/], ["United India Insurance", /UNITEDINDIAINS/], ["Zurich Kotak", /KOTAKGENERAL|ZURICHKOTAK/],
  ["Universal Sompo", /UNIVERSALSOMPO/], ["Shriram General", /SHRIRAMGENERAL/], ["Magma General", /MAGMAHDI|MAGMAGENERAL/], ["Liberty General", /LIBERTYGENERAL|LIBERTYVIDEOCON/], ["Navi General", /NAVIGENERAL/],
];
const FUND = /MUTUALFUND|MUTUALFD|INDIANCLEARING|INDIANCLEARINGCORP|BSESTAR|BSESTARMF|NSCCL|NSECLEARING|NSEMF|PPFAS|KFINTECH|CAMSPAY|MFUTILITIES|SIPDEBIT|SIPPAYMENT/;
const FUND_WORDS = / (SIP|MF|MUTUAL|ICCL|AMC) /;
const BROKER = [["Zerodha", /ZERODHA/], ["Groww", /GROWW|NEXTBILLION/], ["Upstox", /UPSTOX|RKSVSEC/], ["Angel One", /ANGELONE|ANGELBROK/], ["ICICI Direct", /ICICIDIRECT|ICICISEC/], ["HDFC Securities", /HDFCSEC/], ["Kotak Securities", /KOTAKSEC/], ["Sharekhan", /SHAREKHAN/], ["Motilal Oswal", /MOTILALOSWAL/], ["5paisa", /5PAISA/], ["Dhan", /DHANSEC|MONEYLICIOUS/], ["Paytm Money", /PAYTMMONEY/]];
const DEMAT = /DEMATCH|DPCHARGE|DPAMC|DEMATAMC|DEMATANNUAL|DPANNUAL/;
const GOLD = /GOLDLOAN|MUTHOOT|MANAPPURAM|IIFLGOLD|GOLDLN/;
const LENDER = [["Bajaj Finance", /BAJAJFIN/], ["LIC Housing Finance", /LICHFL|LICHOUSING/], ["HDB Financial", /HDBFIN/], ["Tata Capital", /TATACAPITAL/], ["Home Credit", /HOMECREDIT/], ["Cholamandalam Finance", /CHOLAMANDALAMINV|CHOLAFIN/], ["Shriram Finance", /SHRIRAMFIN|SHRIRAMTRANSPORT/], ["Mahindra Finance", /MAHINDRAFIN|MMFSL/], ["PNB Housing", /PNBHOUSING/], ["IDFC First", /IDFCFIRSTLOAN/], ["Aditya Birla Finance", /ADITYABIRLAFIN|ADITYABIRLACAP/]];
const STATE = /(PMKISAN|PAHAL|LPGSUB|DBTL|MGNREGA|NREGA|UIDAI|SUBSIDY|SCHOLARSHIP)/;
const BOUNCE = /(RETURN|RTN|UNPAID|BOUNCE|INSUFFICIENT|DISHONOU?R|REJECT|REVERSAL|FAILED|PENAL|MANDATE(CHARGE|REG|VERIF|CHG))/;
const PERSONAL = / (UPI|IMPS|NEFT|RTGS|POS|ATM|ECOM) /;
const PULLED = / (ACH|NACH|ECS|SI|EMANDATE|MANDATE|AUTOPAY|ACHDR|NACHDR|ACHD|NACHD|DIRECT DEBIT) /;

/** Which government cover a line names, whatever its amount or direction. */
function coverNamed(text) {
  const s = squeeze(text), w = spaced(text);
  if (/PMJJ|JEEVANJYOTI|JEEVANJYOTHI| JJBY /.test(s) || / (JJBY|PM JJBY|PMJJBY) /.test(w)) return "pmjjby";
  if (/PMSBY|SURAKSHABIMA|PMSURAKSHA/.test(s) || / (SBY|PMSB) /.test(w)) return "pmsby";
  return "";
}
// The lowest price either cover has had for part of a year is above these. A smaller debit is a fee or a test.
const LEAST = { pmjjby: 80, pmsby: 10 };

/** True when a line says that the payment failed or came back. */
export const cameBack = (text) => BOUNCE.test(squeeze(text)) || / (REV|REVERSED|REFUND|REFUNDED) /.test(spaced(text));

/** The cover year runs 1 June to 31 May. A premium taken in late May pays for the year ahead. */
export function coveredUntil(debitedOn) {
  const [y, m, d] = debitedOn.split("-").map(Number);
  return `${m > 5 || (m === 5 && d >= 15) ? y + 1 : y}-05-31`;
}

const cleanName = (text) => text.replace(/s ?a ?l ?a ?r ?y|d ?i ?v ?i ?d ?e ?n ?d|p ?a ?y ?r ?o ?l ?l/gi, " ")
  .replace(/\b(ACH|NACH|ECS|NEFT|IMPS|RTGS|UPI|DEP(OSIT)?|CR|DR|C|D|BY|TO|TRANSFER|TRF|CREDIT|DEBIT|FROM|CMS|INB|INT|FINAL|INTERIM|DIVIDEND|DIV|FY|SALARY|SAL|FOR|PAYROLL|RENT|LIMITED|LTD|PVT|PRIVATE|INDN?|SI|EMI|LOAN|CHQ|CHEQUE|INST(ALMENT|ALLMENT)?|INSTL|BRN|TRN|EQUITY|SHARES?|RECOVERY|MONTHLY|INSTALLMENT|PAYMENT|PYMT|ACHDR|ACHCR|NACHDR|NACHCR)\b/gi, " ")
  .replace(/\b[A-Z]*\d[\w]*\b/gi, " ").replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/gi, " ").replace(/[^A-Za-z&. ]+/g, " ").replace(/\s+/g, " ").trim();
const title = (s) => s.toLowerCase().replace(/(^|[ .&])([a-z])/g, (m) => m.toUpperCase()).slice(0, 40);

const KINDS = {
  pmjjby: { order: 1, claim: true }, pmsby: { order: 2, claim: true }, life: { order: 3, claim: true }, employer: { order: 4, claim: true }, account: { order: 5, claim: true },
  deposit: { order: 6, claim: true }, fund: { order: 7, claim: true }, shares: { order: 8, claim: true }, apy: { order: 9, claim: true }, nps: { order: 9, claim: true }, savings: { order: 10, claim: true }, locker: { order: 11, claim: true },
  general: { order: 12, claim: true }, gold: { order: 13, claim: true }, loan: { order: 14, claim: false }, card: { order: 15, claim: false }, pension: { order: 16, claim: false }, price436: { order: 17, claim: false }, after: { order: 18, claim: false },
};

/** Name what one row of a statement means, or return null. This is the part other sites can reuse. */
export function whatIsThis(row) {
  // Shops and hospitals such as "Max Lifestyle" and "Life Care" are not insurers.
  const s = squeeze(row.text.replace(/\/HDFC\/SEC\b|life ?(style|care|line|science|spa)\w*/gi, " ")), w = spaced(row.text).replace(" NON RD ", " ");
  const out = row.debit > 0, inn = row.credit > 0;
  const amount = row.debit || row.credit;
  const hit = (kind, who = "") => ({ kind, who });
  const cover = coverNamed(row.text);
  if (cover) return out && row.debit >= LEAST[cover] ? hit(cover) : null;
  if (/ATALPENSION|APYCONTRI/.test(s) || / APY /.test(w)) return hit("apy");
  if (/NPSTRUST|NATIONALPENSION|PROTEAN|ENPS/.test(s) || / NPS /.test(w)) return hit("nps");
  if (GOLD.test(s)) return hit("gold", /MUTHOOT/.test(s) ? "Muthoot" : /MANAPPURAM/.test(s) ? "Manappuram" : "");
  for (const [who, re] of LENDER) if (re.test(s) && out) return hit("loan", who);
  if (FUND.test(s) || (FUND_WORDS.test(w) && !/ (CC|CREDIT CARD) /.test(w) && (PULLED.test(w) || / (SIP|MUTUAL) /.test(w)))) return hit("fund", fundName(row.text));
  for (const [who, re, word] of LIFE) if (re.test(s) || word?.test(w)) return hit("life", who);
  for (const [who, re] of GENERAL) if (re.test(s)) return hit("general", who);
  if (/LIFEINS|JEEVANBIMA/.test(s) || / LIFE (INS|INSUR|PREM|ASSUR)/.test(w)) return hit("life", title(cleanName(row.text.replace(/\bins(urance)?\b.*$/i, "").replace(/\bprem(ium)?\b.*$/i, ""))));
  if (/ (HEALTH|MOTOR|GENERAL|VEHICLE) INS/.test(w) || / INSUR /.test(w) || /INSURANCE/.test(s)) return hit("general", title(cleanName(row.text.replace(/\bins(urance)?\b.*$/i, ""))));
  if (/LOCKERR|LOCKERFEE|LOCKERCH|LKRRENT|SAFEDEPOSITLOCKER|SDVRENT/.test(s) || / (LOCKER|LKR|SDV) /.test(w)) return out ? hit("locker") : null;
  for (const [who, re] of BROKER) if (re.test(s)) return hit("shares", who);
  if (DEMAT.test(s)) return hit("shares");
  if (inn && (/ (PAYROLL|WAGES|SAL) /.test(w) || /SALARY/.test(s))) return hit("employer", title(cleanName(row.text)));
  if (inn && (/ (EPFO|EPF|CPPC|SPARSH|PPO) /.test(w) || /PENSION/.test(s))) return hit("pension");
  if (/ (PPF|SSY|SSA|SCSS|NSC|KVP|SUKANYA) /.test(w)) return hit("savings");
  if (/ (FD|FDR|TDR|STDR|RD|E ?FD|RECURRING|TERM DEP\w*|FIXED DEP\w*) /.test(w) || /FIXEDDEP|TERMDEP|RECURRINGDEP|RDINSTAL|FDINT|INTONFD|FDTHROUGH/.test(s)) return hit("deposit");
  if (inn && !STATE.test(s) && (/ (DIV|DIVDND|DVD|INTDIV|FNLDIV|FINDIV|INTRMDIV) /.test(w) || /DIVIDEND/.test(s))) return hit("shares", title(cleanName(row.text)));
  if (out && / (EMI|LOAN|LN) /.test(w)) return hit("loan", title(cleanName(row.text)));
  if (out && / (CREDIT CARD|CC PAYMENT|CARD PAYMENT|CRED CLUB|CREDITCARD) /.test(w)) return hit("card");
  // A company that pays a small amount straight in, without a transfer from a person, is often paying a dividend.
  if (inn && amount < 25000 && !STATE.test(s) && / (ACH C|ACH CR|NACH CR|ACHCR|NACHCR|ACH CREDIT|NACH C|ACHC) /.test(w) && !/(REFUND|ITDTAX|CASHBACK|REVERSAL)/.test(s)) return hit("shares", title(cleanName(row.text)));
  if (out && row.debit === 436 && !PERSONAL.test(w) && !/ (AMAZON|FLIPKART|SWIGGY|ZOMATO|BILL\w*|RECHARGE) /.test(w)) return hit("price436");
  return null;
}

function fundName(text) {
  const m = /([A-Za-z&]+(?: [A-Za-z&]+){0,3}) (?:mutual fund|mutual|mf)\b/i.exec(text.replace(/[^A-Za-z& ]+/g, " ").replace(/\b(indian clearing corp\w*|nse clearing|bse star|bse|nse|limited|ltd)\b/gi, " ").replace(/\s+/g, " "));
  const name = m ? cleanName(m[1]) : "";
  return name && !/^(bse|nse|star|indian clearing.*)$/i.test(name) ? `${title(name)} Mutual Fund` : "";
}

/** A transfer to an account in the person's own name at another bank points to an account the family may not know. */
function ownAccount(row, about, codes) {
  if (!about.holder || BOUNCE.test(squeeze(row.text))) return null;
  const names = about.holder.toUpperCase().split(" ").filter((n) => n.length > 2);
  const joined = row.text.toUpperCase().replace(/\s+/g, "");
  if (!names.length || names.join("").length < 5 || !names.every((n) => joined.includes(n))) return null;
  const code = [...`${row.text} ${joined}`.toUpperCase().matchAll(/\b([A-Z]{4})0[A-Z0-9]{3,6}\b/g)].map((m) => m[1]).find((c) => !about.ifsc.startsWith(c));
  if (!code) return null;
  return { kind: "account", who: codes[code] ?? `Another bank (branch code starts ${code}0)` };
}

/**
 * @param {Array} rows  Rows from read-statement.js, oldest first.
 * @param {{about?: object, codes?: object, diedOn?: string, today?: string}} [options]  `codes` maps bank codes to names.
 * @returns {{finds: Array, from: string, to: string, afterDeath: Array, sure: number}}
 */
export function findMoney(rows, { about = { holder: "", ifsc: "", nominee: "" }, codes = {}, diedOn = "", today = "" } = {}) {
  const groups = new Map();
  const bounced = [];
  for (const [index, row] of rows.entries()) {
    // A premium that came back bought nothing, so it cancels the payment it returns.
    const returned = row.credit > 0 && groups.get(coverNamed(row.text))?.rows;
    if (returned) {
      const paid = returned.findLastIndex((r) => r.debit === row.credit);
      if (paid >= 0) returned.splice(paid, 1);
      if (!returned.length) groups.delete(coverNamed(row.text));
      continue;
    }
    const meaning = ownAccount(row, about, codes) ?? whatIsThis(row);
    if (!meaning) continue;
    const s = squeeze(row.text);
    if (BOUNCE.test(s) && !["pmjjby", "pmsby"].includes(meaning.kind)) { bounced.push({ ...meaning, date: row.date }); continue; }
    if (BOUNCE.test(s)) continue;
    const single = ["employer", "life", "general", "account", "fund", "shares", "loan", "gold"].includes(meaning.kind);
    const key = single ? `${meaning.kind}:${squeeze(meaning.who).slice(0, 14)}` : meaning.kind;
    if (!groups.has(key)) groups.set(key, { ...meaning, rows: [] });
    groups.get(key).rows.push({ index, ...row });
  }
  const from = rows[0]?.date ?? "", to = rows.at(-1)?.date ?? "";
  const finds = [];
  for (const g of groups.values()) {
    const last = g.rows.at(-1), find = { id: "", kind: g.kind, who: g.who, rows: g.rows, last: last.date, amount: last.debit || last.credit, times: g.rows.length, worth: 0, state: "ask" };
    if (g.kind === "pmjjby" || g.kind === "pmsby") {
      // Premiums of ₹330 and ₹12 were charged before June 2022; the test is the date, not the price.
      find.coveredUntil = g.rows.map((r) => coveredUntil(r.date)).sort().at(-1);
      const when = diedOn || to;
      const inForce = g.rows.some((r) => r.date <= when && when <= coveredUntil(r.date));
      find.state = inForce ? "strong" : "lapsed";
      // An old statement with no date of death proves only that the cover once existed.
      find.needsDate = inForce && !diedOn && Boolean(today) && find.coveredUntil < today;
      find.worth = inForce && !find.needsDate && g.kind === "pmjjby" ? 200000 : 0;
      find.firstMonth = inForce && g.kind === "pmjjby" && Boolean(diedOn) && g.rows.length === 1 && g.rows[0].date > shift(diedOn, -30);
    } else if (["life", "general"].includes(g.kind)) {
      const gap = g.rows.length > 1 ? (at(last.date) - at(g.rows[0].date)) / DAY / (g.rows.length - 1) : 365;
      const overdue = (at(diedOn || to) - at(last.date)) / DAY > gap + 45;
      find.state = overdue || bounced.some((b) => b.kind === g.kind && b.who === g.who && b.date >= last.date) ? "lapsed" : "strong";
      find.every = g.rows.length > 1 ? (gap < 45 ? "every month" : gap < 120 ? "every quarter" : gap < 250 ? "every half year" : "every year") : "";
    } else if (g.kind === "employer") {
      find.state = (at(diedOn || to) - at(last.date)) / DAY > 75 ? "lapsed" : "strong";
    } else if (g.kind === "price436") find.state = "ask";
    else find.state = "strong";
    finds.push(find);
  }
  // The exact price of the cover, with no name on it, is only worth a question, and only if the cover was not found.
  const named = finds.some((f) => f.kind === "pmjjby");
  const kept = finds.filter((f) => !(f.kind === "price436" && named));
  // Several small payers of dividends are one find: shares.
  const payers = kept.filter((f) => f.kind === "shares");
  if (payers.length > 1) {
    const one = payers[0];
    one.payers = [...new Set(payers.map((p) => p.who).filter(Boolean))];
    one.who = "";
    one.rows = payers.flatMap((p) => p.rows).sort((a, b) => a.index - b.index);
    one.times = one.rows.length; one.last = one.rows.at(-1).date;
    kept.splice(0, kept.length, ...kept.filter((f) => f.kind !== "shares" || f === one));
  }
  const afterDeath = diedOn ? rows.map((r, index) => ({ index, ...r })).filter((r) => r.date > diedOn && r.debit > 0) : [];
  kept.sort((a, b) => KINDS[a.kind].order - KINDS[b.kind].order || b.times - a.times);
  kept.forEach((f, i) => { f.id = `find-${i + 1}`; f.claim = KINDS[f.kind].claim; });
  return { finds: kept, from, to, afterDeath, sure: kept.reduce((sum, f) => sum + f.worth, 0) };
}
