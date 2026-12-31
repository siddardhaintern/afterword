// "The bank said no. Is it allowed to?" Checks what a bank asks a family for against
// RBI's directions of 26 September 2025 (RBI/2025-26/82). Pure functions: no page, no AI.
import { SOURCES } from "./rules.js";

const LIMIT = (c) => (c.cooperative ? "₹5 lakh" : "₹15 lakh");
const within = (c) => c.amount === "under_5_lakh" || (c.amount === "5_to_15_lakh" && !c.cooperative);
const over = (c) => c.amount === "over_15_lakh" || (c.amount === "5_to_15_lakh" && c.cooperative);
const no = (para, says, ask) => ({ verdict: "no", para, says, ask });
const yes = (para, says) => ({ verdict: "yes", para, says });
const depends = (para, says, ask = "") => ({ verdict: "depends", para, says, ask });

const DAYS = /(\d{1,3})\s*(?:to|-|–|se)?\s*(\d{1,3})?\s*(working|calendar|business|bank)?\s*(days?|din|dino|दिन|weeks?|hafte|haft[ae]|हफ्ते|months?|mahin[ae]|महीने)/i;
const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty five": 45, "forty-five": 45, sixty: 60, ninety: 90, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, chhe: 6, एक: 1, दो: 2, तीन: 3, चार: 4, छह: 6 };
const NUMBER = new RegExp(`(?<![\\p{L}\\p{M}-])(${Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join("|")})(?= (?:(?:working|calendar|business|bank) )?(?:days?|din|दिन|weeks?|haft|हफ्त|months?|mahin|महीन))`, "giu");
/** "two months" as "2 months". Only before a length of time, so "do" and "one" stay words elsewhere. */
const inDigits = (text) => text.replace(NUMBER, (word) => NUMBERS[word.toLowerCase()]);
const daysIn = (text) => {
  const m = DAYS.exec(text);
  if (!m) return 0;
  const n = Number(m[2] || m[1]);
  return /week|haf|हफ/i.test(m[4]) ? n * 7 : /month|mahi|मही/i.test(m[4]) ? n * 30 : n;
};

const RULES = [
  {
    id: "succession", name: "A succession certificate, probate or court order",
    asks: /succession|probate|letters? of administration|court (?:order|certificate|decree|paper)|court se|(?:go|going|went|come|apply) (?:first )?(?:to|through|from) (?:the |a )?(?:civil )?court|court (?:jao|jaana|jana)|उत्तराधिकार|कोर्ट|न्यायालय|varis(?:ana)? (?:certificate|praman)/i,
    rule: (c) => {
      if (c.nominee === "yes") return no(c.locker ? "21" : "9", c.locker ? "With a nominee, a locker needs no succession certificate, probate or indemnity bond, unless the nomination itself has a problem." : "With a nominee, the bank may not insist on a succession certificate, letter of administration or probate, whatever the amount. Only a court order can stop the payment.", "settle the claim on the three documents the directions list: the claim form in Annex I-A, the death certificate, and the nominee's identity and address proof");
      if (c.dispute) return yes("11(b)", "When heirs disagree, the bank may wait for a court document.");
      if (c.will) return depends("11(a)", "With a will, the bank normally asks for probate. If nobody disputes the will, it may choose to go without.", "use the freedom paragraph 11(a) gives you, and accept the will without probate");
      if (c.nominee !== "no") return depends("9", "First ask whether a nominee is registered. If one is, the bank may not insist on this, whatever the amount.", "tell me in writing whether a nominee or survivor is registered");
      if (c.locker) return no("23(b)", "For a locker with no nominee, no will and no dispute, the bank must use the simple procedure, without a succession certificate or court order.", "follow the simple procedure in paragraph 23(b)");
      if (within(c)) return no("10(a)", `Up to ${LIMIT(c)}, with no will and no dispute, the bank must settle on its simple list of papers. A succession certificate is not on that list.`, "settle the claim on the documents listed in paragraph 10(a)");
      if (over(c)) return depends("10(b)", `Above ${LIMIT(c)}, a succession certificate is one way, not the only way. A legal heir certificate or a sworn affidavit, with an indemnity bond, is the other.`, "accept the second route in paragraph 10(b): a legal heir certificate or sworn affidavit, with the bond and no-objection letters");
      return depends("10", `It turns on the total with interest. Up to ${LIMIT(c)} it is not on the list. Above that it is one of two ways.`, "tell me the total amount with interest, and which part of paragraph 10 you are applying");
    },
  },
  {
    id: "surety", name: "A surety or guarantor",
    asks: /suret(?:y|ies)|(?:people|persons?|someone|friends?|neighbou?rs?|relatives?|customers?|log) (?:as|for) (?:a )?(?:security|guarant)|guarantor|guarantee|zamanat|jamanat|zamin|jamin|जमानत|गारंट/i,
    rule: (c) => {
      if (c.nominee === "yes") return no("9", "With a nominee, the bank may not ask anyone for a surety, whatever the amount.", "drop the request for a surety");
      if (c.will || c.dispute) return no("11(c)", "In a claim with a will or a dispute, the bank may not insist on a surety from someone else.", "drop the request for a surety");
      if (c.nominee === "no" && within(c)) return no("10(a)", `Up to ${LIMIT(c)}, the bank may not take a surety from another person.`, "drop the request for a surety");
      if (c.nominee === "no" && over(c)) return depends("10(b)", `Above ${LIMIT(c)}, the bank may ask for a surety, unless you bring a succession certificate.`);
      return depends("9 and 10", `Not allowed with a nominee, or up to ${LIMIT(c)} without one. Above that, it can be.`, "tell me in writing whether a nominee is registered, and the total amount");
    },
  },
  {
    id: "indemnity", name: "An indemnity bond",
    asks: /indemnit|क्षतिपूर्ति|bond (?:bhar|sign|de)/i,
    rule: (c) => (c.nominee === "yes" ? no(c.locker ? "21" : "9", "With a nominee, the bank may not ask for an indemnity bond.", "drop the request for an indemnity bond") : c.nominee === "no" ? yes(c.locker ? "25" : "10(a)", `With no nominee, this is on RBI's list. Use the standard form, Annex ${c.locker ? "I-H" : "I-C"}.`) : depends("9 and 10", "Not allowed with a nominee. Without one, it is on RBI's list.", "tell me in writing whether a nominee is registered")),
  },
  {
    id: "heir-certificate", name: "A legal heir certificate",
    asks: /legal heir (?:certificate|cert|praman)|heirship|varis(?:an)? praman|वारिस[^।]{0,12}(?:प्रमाण|सर्टिफिकेट)/i,
    rule: (c) => (c.nominee === "yes" ? no(c.locker ? "18" : "9", "With a nominee, it is not among the papers the bank should ask for.", "settle the claim on the claim form, the death certificate and the nominee's identity and address proof") : c.nominee === "no" ? depends(c.locker ? "23(b)" : over(c) ? "10(b)" : "10(a)", c.locker || over(c) ? "It is one of two choices. A sworn affidavit in Annex I-E, by someone who knows the family, does the same job." : "It is one of two choices. A declaration in Annex I-E, by someone who knows the family, does the same job.", "accept Annex I-E, signed by an independent person who knows the family, in its place") : depends("9 and 10", "Not needed with a nominee. Without one, it is one of two choices.", "tell me in writing whether a nominee is registered")),
  },
  {
    id: "all-heirs", name: "Signatures from every heir",
    asks: /(?:all|every|sabhi|saare|sab) (?:the )?(?:legal )?(?:heirs?|family members?|children|bachche|varis|waris)|no[- ]?objection|\bnoc\b|disclaimer|सभी (?:वारिस|बच्चे)|(?:भाई|भाइ|बहन|बेट|बच्च|वारिस|परिवार)[^।.,?!]{0,40}(?:हस्ताक्षर|दस्तखत|साइन)|\b(?:brothers?|sisters?|siblings?|sons?|daughters?|children|kids|heirs?|relatives|famil(?:y|ies)|bhai(?:yon|yo)?|beh[ae]n(?:on|o)?|bachche|bachchon|bet[aei]|betiyon|varis|waris)\b(?:(?!\b(?:nominee|or|ya)\b)[^.;,?!।]){0,40}\b(?:sign(?:s|ed|ing|atures?)?|sahi|dastakhat|consent)\b|\b(?:sign(?:s|ed|ing|atures?)?|sahi|dastakhat|consent)\b (?:of|from|by) (?:(?!\b(?:nominee|or|ya)\b)[^.;,?!।]){0,30}\b(?:brothers?|sisters?|siblings?|sons?|daughters?|children|kids|heirs?|relatives|famil(?:y|ies)|bhai(?:yon|yo)?|beh[ae]n(?:on|o)?|bachche|bachchon|bet[aei]|betiyon|varis|waris)\b/i,
    rule: (c) => (c.nominee === "yes" ? no("9", "With a nominee, the other heirs do not have to sign. The nominee receives the money on behalf of the heirs, whose own rights stay as they are.", "settle the claim with the nominee") : c.nominee === "no" ? yes("10(a)", "Heirs who are not claiming sign a no-objection letter, Annex I-D. Heirs who are claiming sign the claim form.") : depends("9 and 10", "Not needed with a nominee. Without one, heirs who are not claiming sign Annex I-D.", "tell me in writing whether a nominee is registered")),
  },
  {
    id: "branch", name: "Only the home branch",
    asks: /(?:home|base|parent|same|own|original|concerned|mother|main) branch|branch where|jis branch|usi branch|wahi branch|(?:apni|apne) branch|go to (?:the|your) .{0,20}branch|उसी शाखा|मूल शाखा/i,
    rule: () => no("29", "You may hand in the claim at any branch of the bank, and it must give you an acknowledgment.", "accept the claim at this branch and acknowledge it"),
  },
  {
    id: "receipt", name: "No written acknowledgment",
    asks: /(?:no|not|cannot|can't|won't|dont|don't|nahi|without|refus\w*) .{0,40}(?:receipt|acknowledg|in writing|written|likh ?kar|likhit)|(?:receipt|acknowledg\w*|likh ?kar|likhit) .{0,25}(?:nahi|not|no)|रसीद नहीं/i,
    rule: () => no("29", "The bank must acknowledge the claim, list in writing any paper that is missing, and confirm in writing once it has them all.", "give me a written acknowledgment, with a list of anything that is missing"),
  },
  {
    id: "wait", name: "A wait of more than 15 days", asks: DAYS,
    when: (text) => daysIn(text) > 15 && !/(?:last|past|pichhle|within|andar|before|for the) *$/i.test(text.slice(0, DAYS.exec(text).index)) && !/^ *(?:ago|back|pehle|earlier|old|पहले)/i.test(text.slice(DAYS.exec(text).index + DAYS.exec(text)[0].length)),
    rule: (c, text) => (c.locker ? no("32 and 34", "Once the bank has every paper, it has 15 calendar days to fix a day to open the locker. After that it owes you ₹5,000 for each day of delay.", "fix a day to open the locker within 15 calendar days") : no("31 and 33", `Once the bank has every paper, it has 15 calendar days to settle, not ${daysIn(text)}. If the delay is its fault, it must pay interest of at least the Bank Rate plus 4% a year.`, "settle the claim within 15 calendar days of receiving all the documents")),
  },
  {
    id: "penalty", name: "A penalty for closing a fixed deposit early",
    asks: /penal|penalty|charge.{0,25}(?:premature|break|early)|premature|(?:fd|fixed deposit).{0,40}(?:maturity|mature|cannot be (?:closed|broken)|lock)|todne|जुर्माना/i,
    rule: (c, text, maybe) => maybe ? depends("13", "It is not clear that the bank has charged a penalty. It should not: after a depositor's death, a fixed deposit can be closed early without one, even in a lock-in period. Ask the bank to confirm that before you close it.") : no("13", "After a depositor's death, a fixed deposit can be closed early without a penalty, even in a lock-in period. RBI requires banks to put this in the account opening form.", "close the deposit without a penal charge"),
  },
  {
    id: "too-late", name: "It is too late to claim",
    asks: /too late|time[- ]barred|time limit (?:is |has )?(?:over|passed|expired)|claim (?:has )?expired|deadline (?:has )?passed|bahut (?:late|der)|der ho gayi|samay (?:nikal|khatam)|देर हो/i,
    rule: () => ({ ...no("", "There is no last date for a family to claim a bank deposit. Even money moved to RBI's fund after ten years can still be claimed through the bank.", "accept the claim"), source: "yourMoney" }),
  },
  {
    id: "stamp", name: "Stamp paper or a notary",
    asks: /stamp paper|notari|notary|affidavit|शपथ ?पत्र|हलफनामा|halafnama/i,
    rule: (c) => (c.nominee === "yes" ? no(c.locker ? "18" : "9", "With a nominee, neither is on the list of papers.", "settle the claim on the listed papers") : c.nominee === "no" && within(c) && !c.locker ? depends("10(a)", `Up to ${LIMIT(c)}, the statement about the heirs is a signed declaration. It does not have to be sworn. State stamp duty can still apply to the indemnity bond.`, "accept the declaration in Annex I-E without a sworn affidavit") : c.nominee === "no" ? yes(c.locker ? "23(b)" : "10(b)", "Here the statement about the heirs has to be a sworn affidavit, unless you bring a legal heir certificate.") : depends("9 and 10", "Not needed with a nominee.", "tell me in writing whether a nominee is registered")),
  },
];

const NOT_ASKED = /(?:\bno need\b|not (?:be )?(?:needed|required|necessary)|(?:\b(?:do|does|did|has|have|had|will|would|is|was)(?: not|n'?t)|\bnever|no longer) (?:\w+ )?(?:need|require|ask|insist|want|demand|take (?:\d|that|more|long))|without (?:asking|needing|requiring|insisting)|without (?:a |any |the )?$|\b(?:waived?|waiving|withdrew|withdrawn|dropped|cancelled)\b|zaroorat nahi|zarurat nahi|nahi (?:chahiye|maang|mang)|नहीं (?:चाहिए|मांग|माँग)|ज़?रूरत नहीं)/i;
// "Will not waive it" and "nothing except it" are demands, although they hold a "not".
const STILL_ASKED = /\b(?:refus\w*|won'?t|not|never|cannot|can'?t|denied|declin\w*)\b.{0,25}\b(?:waiv|refund|withdr|drop|cancel|remov|revers|return)|\b(?:except|unless|other than|until|anything but)\b/i;
const NO_PENALTY = /\b(?:no|zero|nil|without|free of)\b(?: \w+){0,2} (?:penal|charge)|(?:\b(?:do|does|did|has|have|had|will|would|is|was)(?: not|n'?t)|\bnever) (?:\w+ ){0,3}(?:charg|levi|levy|appl|impos|deduct|collect|cut|ask|take|took|penal)|\b(?:waive|refund|revers|return|remov|cancel)\w*|(?:penalty|charge|jurmana)\b.{0,15}\bnahi|जुर्माना नहीं/i;
const ONLY_MAYBE = /\b(?:may|might|could|if|whether|shayad|ho sakta)\b|शायद|\?/i;

/** Whether a clause really makes the demand: "yes", "no" or "maybe". */
function demanded(id, clause) {
  const still = STILL_ASKED.test(clause);
  if (id === "penalty") {
    if (/\b(?:refus\w*|won'?t|not|cannot|can'?t|never)\b.{0,40}\bwithout\b/i.test(clause) || still) return "yes";
    if (NO_PENALTY.test(clause)) return "no";
    return ONLY_MAYBE.test(clause) ? "maybe" : "yes";
  }
  return id !== "receipt" && NOT_ASKED.test(clause) && !still ? "no" : "yes";
}

// PPF and similar schemes are run by banks, but RBI's directions leave them out.
const SCHEME = "(?:ppf|scss|senior citizens?'? sav\\w*(?: scheme)?|sukanya(?: samriddhi)?|ssy|nsc|kvp|kisan vikas(?: patra)?|पीपीएफ|सुकन्या)";
const BANKED = "(?:savings?|current|fd|fixed deposit|term deposit|rd|recurring(?: deposit)?|locker|bank account|joint account|बचत|लॉकर|एफडी)";
const LEFT_OUT = "\\b(?:not|except|excluding|other than|apart from)(?: (?:for|from|in|on|about))?(?: (?:the|a|an|his|her|their|my|our))? ";
/** Which products a piece of text is about, leaving out any it only rules out ("not the PPF"). */
function productsIn(text) {
  const kept = text.replace(new RegExp(`${LEFT_OUT}(?:${SCHEME}|${BANKED})`, "gi"), " ");
  const scheme = new RegExp(`(?<![\\p{L}\\p{M}])${SCHEME}(?![\\p{L}\\p{M}])`, "iu"), banked = new RegExp(`(?<![\\p{L}\\p{M}])${BANKED}(?![\\p{L}\\p{M}])`, "iu");
  return { scheme: scheme.test(kept), banked: banked.test(kept.replace(new RegExp(SCHEME, "gi"), " ")) };
}
// "a PPF and a savings account" is one list, so it stays in one piece.
const LIST = new RegExp(` and (?=(?:(?:for|on|in) )?(?:(?:the|a|an|his|her|their|my|our) )?(?:${SCHEME}|${BANKED})(?: (?:account|deposit)s?)?\\s*(?:[.,;?!]|$))`, "gi");
const clausesOf = (line) => line.replace(LIST, " & ").split(/,|;| but | and | while | whereas | lekin | par |।/i);
const sentences = (text) => String(text).slice(0, 4000).split(/(?<=[.!?।;])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

/**
 * @param {string} said  What the bank said or wrote.
 * @param {{nominee, amount, cooperative, will, dispute, locker}} about
 * @returns {{points: Array, outside: boolean}}  One point for each thing the bank asked for.
 */
export function checkBank(said, about = {}) {
  const c = { nominee: "unsure", amount: "unsure", cooperative: false, will: false, dispute: false, locker: /locker|लॉकर/i.test(said), ...about };
  const all = productsIn(String(said));
  const points = [];
  if (all.scheme && !all.banked) return { points, outside: true, about: c };
  let current = { scheme: false, banked: true };
  for (const words of sentences(said)) {
    const line = inDigits(words);
    // A sentence that names no product is about the one before it.
    const named = productsIn(line);
    if (named.scheme || named.banked) current = named;
    for (const r of RULES) {
      const m = r.asks.exec(line);
      if (!m || (r.when && !r.when(line)) || points.some((p) => p.id === r.id)) continue;
      const parts = clausesOf(line).filter((part) => r.asks.test(part));
      const clause = parts.find((part) => { const p = productsIn(part); return (p.banked || !p.scheme) && demanded(r.id, part) !== "no"; }) ?? (parts.length ? "" : line);
      if (!clause) continue;
      const here = productsIn(clause), scope = here.scheme || here.banked ? here : current;
      const sure = demanded(r.id, clause);
      if ((scope.scheme && !scope.banked) || sure === "no") continue;
      points.push({ id: r.id, name: r.name, quote: words.slice(0, 220), ...r.rule(c, line, sure === "maybe") });
    }
  }
  return { points, outside: all.scheme, about: c };
}

/** A polite letter that quotes the rule for each demand the bank should not make. */
export function replyToBank(points, today) {
  const wrong = points.filter((p) => p.ask);
  if (!wrong.length) return "";
  return [
    today, "", "To: The Branch Manager", "Subject: Documents asked for in a deceased customer's claim", "",
    "Thank you for your reply. Please look again at the points below. They refer to the Reserve Bank of India (Settlement of Claims in respect of Deceased Customers of Banks) Directions, 2025 (RBI/2025-26/82, 26 September 2025).", "",
    ...wrong.flatMap((p, i) => [`${i + 1}. ${p.name}. ${p.para ? `Paragraph ${p.para}: ` : ""}${p.says.replace(/\byou\b/g, "the claimant").replace(/\bYou\b/, "The claimant")}`, `   Please ${p.ask}.`, ""]),
    "If you still need this, please tell me in writing which paragraph allows it. If this is not resolved within 30 days, I can take it to the RBI Ombudsman.", "", "[your name]",
  ].join("\n");
}

export const RULE_LINKS = { rbi: SOURCES.rbi, ombudsman: SOURCES.ombudsman, yourMoney: SOURCES.yourMoney };
