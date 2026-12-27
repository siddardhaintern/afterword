// Reads one plain sentence about what the person had. Runs on this page, without AI, and
// keeps nothing but the kinds of organisation, their names, the nominee and an exact date.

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
