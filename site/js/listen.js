// Reads one plain sentence about what the person had. Runs on this page, and keeps nothing but
// the kinds of organisation, their names, the nominee and an exact date. understandWith() uses
// the small trained reader in reader.js; understand() is the fixed-pattern version behind it.

const KNOWN = [
  // Longer names first: "SBI Life" is an insurer, "SBI" is a bank.
  ["insurance", "SBI Life", /\bsbi\s+life\b/], ["insurance", "HDFC Life", /\bhdfc\s+life\b/],
  ["insurance", "ICICI Prudential Life", /\bicici\s+pru(?:dential)?(?:\s+life)?\b/], ["insurance", "Kotak Life", /\bkotak\s+(?:mahindra\s+)?life\b/],
  ["insurance", "Axis Max Life", /\b(?:axis\s+)?max\s+life\b/], ["insurance", "Tata AIA Life", /\btata\s+aia(?:\s+life)?\b/],
  ["insurance", "Bajaj Life", /\bbajaj\s+(?:allianz\s+)?life\b/], ["insurance", "Deepam Life", /\bdeepam(?:\s+life)?\b/],
  ["insurance", "LIC", /\blic\b|एलआईसी/],
  ["bank", "Sahyadri Bank", /\bsahyadri(?:\s+bank)?\b/], ["bank", "State Bank of India", /\bsbi\b|\bstate bank(?:\s+of\s+india)?\b|एसबीआई|स्टेट बैंक/],
  ["bank", "HDFC Bank", /\bhdfc(?:\s+bank)?\b|एचडीएफसी/], ["bank", "ICICI Bank", /\bicici(?:\s+bank)?\b/], ["bank", "Axis Bank", /\baxis(?:\s+bank)?\b/],
  ["bank", "Kotak Mahindra Bank", /\bkotak(?:\s+mahindra)?(?:\s+bank)?\b/], ["bank", "Punjab National Bank", /\bpnb\b|\bpunjab national(?:\s+bank)?\b/],
  ["bank", "Bank of Baroda", /\bbank of baroda\b|\bbob\b(?=\s+(?:account|bank))/], ["bank", "Canara Bank", /\bcanara(?:\s+bank)?\b/],
  ["bank", "Union Bank of India", /\bunion bank(?:\s+of\s+india)?\b/], ["bank", "Bank of India", /\bbank of india\b/], ["bank", "Indian Overseas Bank", /\bindian overseas(?:\s+bank)?\b/],
  ["bank", "Indian Bank", /\bindian bank\b/], ["bank", "Central Bank of India", /\bcentral bank(?:\s+of\s+india)?\b/], ["bank", "IDBI Bank", /\bidbi(?:\s+bank)?\b/],
  ["bank", "Yes Bank", /\byes bank\b/], ["bank", "IDFC First Bank", /\bidfc(?:\s+first)?(?:\s+bank)?\b/], ["bank", "Federal Bank", /\bfederal bank\b/],
  ["mobile", "Nila Mobile", /\bnila(?:\s+mobile)?\b/], ["mobile", "Jio", /\b(?:reliance\s+)?jio\b|जियो/], ["mobile", "Airtel", /\b(?:bharti\s+)?airtel\b|एयरटेल/],
  ["mobile", "Vi", /\bvodafone(?:\s+idea)?\b|\bvi\b(?=\s+(?:number|sim|mobile|phone|connection))/], ["mobile", "BSNL", /\bbsnl\b|बीएसएनएल/],
  ["epf", "", /\bepfo?\b|\bprovident fund\b|\bpf\b|\buan\b|पीएफ|भविष्य निधि/],
  ["tax", "", /\bincome[- ]tax\b|\bpan(?:\s+card)?\b(?=\W|$)|\btax return\b|आयकर|पैन कार्ड/],
  ["aadhaar", "", /\ba+dh?a+r\b|आधार/],
];
// Used only when no organisation of that kind was named.
const GENERIC = [
  ["bank", "", /\bbank\b|\bsavings account\b|\bfixed deposits?\b|\bfd\b|बैंक/],
  ["insurance", "", /\b(?:life )?insurance\b|\binsurer\b|\bpolicy\b|बीमा/],
  ["mobile", "", /\bphone\b|\bmobile\b|\bsim\b|मोबाइल|फ़ोन|फोन/],
];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const NO_NOMINEE = /\bno nominees?\b|\bwithout (?:a |any )?nominee\b|\bnominee (?:is |was )?not\b|\b(?:did not|didn't|never) (?:name|add|register) (?:a |any )?nominee\b|नॉमिनी नहीं/;
const HAS_NOMINEE = /\bnominee\b|नॉमिनी/;
const NOT_THERE = /\b(?:no|not|never|without|didn't have|did not have)\s+(?:\w+\s+){0,2}$/;

function exactDate(text, today) {
  const iso = (y, m, d) => {
    const at = new Date(Date.UTC(y, m - 1, d));
    if (at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return "";
    const out = at.toISOString().slice(0, 10);
    return out <= today ? out : "";
  };
  const name = MONTHS.join("|");
  const year = Number(today.slice(0, 4));
  // Without a year, take the latest such day that is not in the future.
  const guess = (m, d, y) => (y ? iso(Number(y), m, d) : iso(year, m, d) || iso(year - 1, m, d));
  let hit = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${name})[a-z]*\\.?,?(?:\\s+(\\d{4}))?`));
  if (hit) return guess(MONTHS.indexOf(hit[2]) + 1, Number(hit[1]), hit[3]);
  hit = text.match(new RegExp(`\\b(${name})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b,?(?:\\s+(\\d{4}))?`));
  if (hit) return guess(MONTHS.indexOf(hit[1]) + 1, Number(hit[2]), hit[3]);
  // Indian order: day, month, year.
  hit = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/);
  if (hit) return iso(Number(hit[3]), Number(hit[2]), Number(hit[1]));
  const back = /\bday before yesterday\b/.test(text) ? 2 : /\b(?:died|passed(?: away)?)\s+yesterday\b|^yesterday\b/.test(text) ? 1 : /\b(?:died|passed(?: away)?)\s+(?:today|this morning)\b/.test(text) ? 0 : null;
  return back === null ? "" : new Date(Date.parse(`${today}T00:00:00Z`) - back * 86400000).toISOString().slice(0, 10);
}

/** Return {items, diedOn} found in the sentence. diedOn is "" unless one exact day is named. */
export function understand(sentence, today) {
  const text = String(sentence).toLowerCase().replace(/[’‘]/g, "'").slice(0, 2000);
  let rest = text;
  const found = [];
  const look = (list) => {
    for (const [type, label, pattern] of list) {
      const hit = rest.match(pattern);
      if (!hit) continue;
      // Blank out what was read, so "SBI Life" is not read again as "SBI".
      const all = new RegExp(pattern.source, "g");
      rest = rest.replace(all, (m) => " ".repeat(m.length));
      if (!NOT_THERE.test(text.slice(Math.max(0, hit.index - 30), hit.index))) found.push({ type, label, at: hit.index, nominee: "unsure" });
    }
  };
  look(KNOWN);
  look(GENERIC.filter(([type]) => !found.some((f) => f.type === type)));
  found.sort((a, b) => a.at - b.at);
  // A remark about the nominee belongs to the bank or insurer named last before it.
  for (const [i, item] of found.entries()) {
    if (!["bank", "insurance"].includes(item.type)) continue;
    const next = found.slice(i + 1).find((f) => ["bank", "insurance"].includes(f.type));
    const start = found.slice(0, i).some((f) => ["bank", "insurance"].includes(f.type)) ? item.at : 0;
    const part = text.slice(start, next ? next.at : undefined);
    if (NO_NOMINEE.test(part)) item.nominee = "no";
    else if (HAS_NOMINEE.test(part) && !/\bnominee\s*\?|\b(?:if|whether|not sure|don't know)\b[^.]*\bnominee\b/.test(part)) item.nominee = "yes";
  }
  return { items: found.map(({ type, label, nominee }) => ({ type, label, nominee })), diedOn: exactDate(text, today) };
}

// What people call the large ones, beside the registry of every Indian bank.
const ALSO = {
  bank: { sbi: "State Bank of India", "state bank": "State Bank of India", hdfc: "HDFC Bank", icici: "ICICI Bank", axis: "Axis Bank", kotak: "Kotak Mahindra Bank", "kotak bank": "Kotak Mahindra Bank", "kotak mahindra": "Kotak Mahindra Bank",
    pnb: "Punjab National Bank", bob: "Bank of Baroda", baroda: "Bank of Baroda", "baroda bank": "Bank of Baroda", canara: "Canara Bank", "union bank": "Union Bank of India", boi: "Bank of India", iob: "Indian Overseas Bank", "central bank": "Central Bank of India",
    uco: "UCO Bank", idbi: "IDBI Bank", idfc: "IDFC First Bank", "idfc first": "IDFC First Bank", "idfc bank": "IDFC First Bank", indusind: "IndusInd Bank", kvb: "Karur Vysya Bank", cub: "City Union Bank", tmb: "Tamilnad Mercantile Bank", ippb: "India Post Payments Bank", csb: "CSB Bank", "catholic syrian": "CSB Bank", hsbc: "HSBC", citi: "Citibank", citibank: "Citibank", au: "AU Small Finance Bank", "au small finance": "AU Small Finance Bank", dbs: "DBS Bank", "deutsche": "Deutsche Bank", "standard chartered": "Standard Chartered Bank", svc: "SVC Co-operative Bank", "shamrao vithal": "SVC Co-operative Bank", "j k": "Jammu and Kashmir Bank",
    sahyadri: "Sahyadri Bank", "sahyadri bank": "Sahyadri Bank",
    "एसबीआई": "State Bank of India", "स्टेट बैंक": "State Bank of India", "भारतीय स्टेट बैंक": "State Bank of India", "एचडीएफसी": "HDFC Bank", "आईसीआईसीआई": "ICICI Bank", "एक्सिस": "Axis Bank", "कोटक": "Kotak Mahindra Bank", "कोटक महिंद्रा": "Kotak Mahindra Bank", "पंजाब नेशनल": "Punjab National Bank", "पीएनबी": "Punjab National Bank",
    "बैंक ऑफ बड़ौदा": "Bank of Baroda", "केनरा": "Canara Bank", "यूनियन": "Union Bank of India", "बैंक ऑफ इंडिया": "Bank of India", "इंडियन": "Indian Bank", "इंडियन ओवरसीज": "Indian Overseas Bank", "सेंट्रल": "Central Bank of India", "यूको": "UCO Bank", "आईडीबीआई": "IDBI Bank", "यस": "Yes Bank", "फेडरल": "Federal Bank", "बंधन": "Bandhan Bank", "इंडसइंड": "IndusInd Bank", "बैंक ऑफ महाराष्ट्र": "Bank of Maharashtra", "कर्नाटक": "Karnataka Bank" },
  insurance: { lic: "LIC", "lic of india": "LIC", "life insurance corporation": "LIC", "sbi life": "SBI Life", "hdfc life": "HDFC Life", "icici prudential": "ICICI Prudential Life", "icici pru": "ICICI Prudential Life", "icici prudential life": "ICICI Prudential Life", "kotak life": "Kotak Life", "max life": "Axis Max Life", "axis max life": "Axis Max Life",
    "tata aia": "Tata AIA Life", "tata aia life": "Tata AIA Life", "bajaj life": "Bajaj Life", "bajaj allianz": "Bajaj Life", "bajaj allianz life": "Bajaj Life", deepam: "Deepam Life", "deepam life": "Deepam Life", "aditya birla sun life": "Aditya Birla Sun Life", "birla sun life": "Aditya Birla Sun Life", absl: "Aditya Birla Sun Life",
    "pnb metlife": "PNB MetLife", "canara hsbc": "Canara HSBC Life", "canara hsbc life": "Canara HSBC Life", "india first": "IndiaFirst Life", "india first life": "IndiaFirst Life", indiafirst: "IndiaFirst Life", "reliance nippon": "Reliance Nippon Life", "reliance nippon life": "Reliance Nippon Life", "bharti axa": "Bharti AXA", "ageas federal": "Ageas Federal Life",
    "future generali": "Future Generali", "edelweiss tokio": "Edelweiss Life", "edelweiss life": "Edelweiss Life", "shriram life": "Shriram Life", "exide life": "Exide Life", aviva: "Aviva", pramerica: "Pramerica Life", "pramerica life": "Pramerica Life", "sud life": "SUD Life", "star union dai ichi": "Star Union Dai-ichi Life", "star health": "Star Health", "hdfc ergo": "HDFC Ergo", "icici lombard": "ICICI Lombard", "niva bupa": "Niva Bupa", "care health": "Care Health", acko: "Acko", "go digit": "Go Digit", "new india assurance": "New India Assurance", "united india": "United India Insurance", pli: "Postal Life Insurance", "postal life": "Postal Life Insurance", metlife: "PNB MetLife", aegon: "Bandhan Life", shriram: "Shriram Life", edelweiss: "Edelweiss Life", "bandhan life": "Bandhan Life",
    "एलआईसी": "LIC", "जीवन बीमा निगम": "LIC", "एसबीआई लाइफ": "SBI Life", "एचडीएफसी लाइफ": "HDFC Life", "मैक्स लाइफ": "Axis Max Life", "टाटा एआईए": "Tata AIA Life", "बजाज लाइफ": "Bajaj Life", "कोटक लाइफ": "Kotak Life" },
  mobile: { jio: "Jio", "reliance jio": "Jio", airtel: "Airtel", "bharti airtel": "Airtel", vi: "Vi", vodafone: "Vi", idea: "Vi", "vodafone idea": "Vi", bsnl: "BSNL", mtnl: "MTNL", nila: "Nila Mobile", "nila mobile": "Nila Mobile", "जियो": "Jio", "एयरटेल": "Airtel", "बीएसएनएल": "BSNL", "वोडाफोन": "Vi", "आइडिया": "Vi", "वीआई": "Vi" },
};
// Words that say what kind of thing it is, not whose it is.
const PLAIN = new Set("a an the some his her their my our any bank banks account accounts savings saving fixed deposit deposits fd money in life insurance insurer policy term plan number phone mobile sim card connection ka ki ke me mein khata paisa bima tha thi koi unka uska band karna hai बैंक खाता खाते में का की के पैसा जीवन बीमा पॉलिसी था थी मोबाइल नंबर फ़ोन फोन उनका".split(" "));
const flat = (s) => s.toLowerCase().normalize("NFC").replace(/co[\s.-]*op(?:erative|\b)\.?/g, "cooperative").replace(/\b(?:ltd|limited|the)\b/g, " ").replace(/\b(?:lyf|lif|lief)\b/g, "life").replace(/[^a-z0-9\u0900-\u097f]+/g, " ").trim();
const core = (s) => s.replace(/(?:^| )(?:bank|बैंक)$/, "").trim();

/** Letters added, dropped, changed or swapped to get from a to b; stops counting above most. */
function slips(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let older = [], old = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(old[j] + 1, row[j - 1] + 1, old[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
    }
    older = old; old = row;
  }
  return old[b.length];
}

// An unknown name counts only if it says what it is: "Xyz Nagrik Bank" does, "Hum Log" does not.
const SAYS = { bank: /\bbank\b|\bbnk\b|sahakari|cooperative|gramin|grameen|grama\b|बैंक/, insurance: /\blife\b|insur|assur|\bhealth\b|\bpolicy\b|बीमा|लाइफ/, mobile: /\bmobile\b|\btelecom\b|मोबाइल/ };

/** The proper name for what was typed: "" when no name was given, null when it is not one. */
export function properName(type, typed, banks = []) {
  const said = flat(typed), short = core(said), also = ALSO[type];
  if (!also || !said || said.split(" ").every((w) => PLAIN.has(w))) return "";
  if (also[said] || (type === "bank" && also[short])) return also[said] || also[short];
  const list = type === "bank" ? banks.map((name) => [flat(name), name]) : [];
  const exact = list.find(([key]) => key === said || core(key) === short);
  if (exact) return exact[1];
  const nearest = (pairs) => {
    const most = said.length < 4 ? 0 : said.length < 9 ? 1 : 2;
    let best = most + 1, names = new Set();
    for (const [key, name] of pairs) {
      const n = Math.min(slips(said, key, most), type === "bank" && short.length > 3 ? slips(short, core(key), Math.min(most, short.length < 9 ? 1 : 2)) : 99);
      if (n < best) { best = n; names = new Set([name]); } else if (n === best && n <= most) names.add(name);
    }
    return names.size === 1 && best <= most ? [...names][0] : "";
  };
  const near = nearest(Object.entries(also)) || nearest(list);
  if (near) return near;
  const starts = short.length > 3 ? list.filter(([key]) => key.startsWith(`${short} `)) : [];
  if (new Set(starts.map(([key]) => key)).size === 1) return starts[0][1];
  if (!starts.length && !SAYS[type].test(said)) return null;
  return typed.trim().replace(/\s+/g, " ").slice(0, 60).replace(/(^|[\s(.-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
}

// The reader is best with names. These fill in plain items on a list, such as "bank account, phone".
const ITEM = "(?:^|[,.;]\\s*|\\band\\s+)(?:an?\\s+|his\\s+|her\\s+)?";
const END = "(?=\\s*(?:[,.;]|and\\b|$))";
const LISTED = {
  bank: new RegExp(`${ITEM}(?:bank|savings) accounts?${END}|\\bhad an? (?:bank|savings) account\\b`),
  insurance: new RegExp(`${ITEM}(?:life )?insurance(?: policy)?${END}`),
  mobile: new RegExp(`${ITEM}(?:mobile |cell )?phone(?: number)?${END}|\\bphone(?: number)? in (?:his|her|their) name\\b`),
};

/** The same result as understand(), read by the trained reader. */
export function understandWith(reader, banks, sentence, today) {
  const text = String(sentence).slice(0, 2000), items = [];
  // A nominee changes which papers a family brings, so never infer one from a text that names none.
  const aboutNominee = /nom[ia]?n|nomni|नॉमि|नामि|नोमि/i.test(text);
  for (const f of reader.read(text)) {
    if (!aboutNominee) f.nominee = "unsure";
    const label = properName(f.type, f.text, banks);
    if (label === null) continue;
    const same = items.find((i) => i.type === f.type && i.label === label);
    if (!same) items.push({ type: f.type, label, nominee: f.nominee });
    else if (f.nominee !== "unsure") same.nominee = f.nominee;
  }
  for (const [type, pattern] of Object.entries(LISTED)) {
    if (!items.some((i) => i.type === type) && pattern.test(text.toLowerCase())) items.push({ type, label: "", nominee: "unsure" });
  }
  const named = (type) => items.some((i) => i.type === type && i.label);
  // Co-operative banks have their own limit in the Reserve Bank's rules.
  for (const i of items) if (i.type === "bank" && /co-?operative|co-?op\b|sahakari|urban/i.test(i.label)) i.cooperative = true;
  return { items: items.filter((i) => i.label || !ALSO[i.type] || !named(i.type)), diedOn: exactDate(text.toLowerCase().replace(/[’‘]/g, "'"), today) };
}
