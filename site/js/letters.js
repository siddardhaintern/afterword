// Writes each letter from only the facts its reader may have (see disclosure.js).
import { onlyWhatTheyNeed } from "./disclosure.js";
import { longDate } from "./plan.js";
import { TYPES } from "./rules.js";

export const ASK = {
  bank: (i) => [
    "Please stop standing instructions and cards on the account, and tell me in writing:",
    "1. whether a nominee or survivor is registered;",
    "2. the documents you need, using the standard RBI claim forms.",
    "Under RBI's directions of 26 September 2025, a deposit claim is to be settled within 15 calendar days of your receiving all the required documents.",
  ],
  insurance: () => ["Please register a death claim on this policy, and send me your claim form and the full list of documents you need."],
  cover: (i) => [
    `Please give me the claim-cum-discharge form for ${i.label}. The premium was taken from the account above.`,
    "Please also tell me in writing who the nominee is, and which insurer holds the policy.",
  ],
  employer: () => ["Please send me what is due to the family: unpaid salary and leave, gratuity, and any group insurance.", "Please also sign the forms for the provident fund, the pension and the EDLI insurance."],
  fund: () => ["Please send me the form to transfer or redeem these units after a death (transmission), and tell me whether a nominee is registered."],
  shares: () => ["Please send me the form to transfer these shares after a death (transmission), and tell me whether a nominee is registered and whether any dividend is unpaid."],
  pension: () => ["Please send me the form for a claim after a death, and tell me whether the account can be continued by the husband or wife."],
  savings: () => ["Please send me the claim form for this account, and tell me whether a nominee is registered."],
  general: () => ["Please tell me whether this policy was in force, whether anything can be claimed under it, and whether it includes accident cover for the owner."],
  locker: () => ["Please tell me whether a nominee or survivor is registered for the locker, and fix a day to open it.", "Under RBI's directions of 26 September 2025, the bank is to do this within 15 calendar days of receiving all the required documents."],
  loan: () => ["Please send me a statement of the balance on this loan, and tell me in writing whether it was covered by insurance that pays on death.", "This letter is a request for information. It is not a promise to pay."],
  epf: () => ["Please tell me how to claim the provident fund, the family pension and the EDLI insurance together, using the composite claim form for deaths."],
  tax: () => ["I would like to register as legal heir, to file the return for income up to the date of death."],
  aadhaar: () => ["I am reporting this death so that the Aadhaar number can be deactivated."],
  mobile: () => ["Please transfer this number to my name. Please do not disconnect it: it is still needed for other matters."],
};

const blank = (v, label) => v || `[${label}]`;

/** Asks a bank that is past its 15 days for the money, the reasons and the interest. */
export function writeLateLetter(item, record, clock, today) {
  const f = onlyWhatTheyNeed("bank", record);
  return [
    longDate(today),
    "",
    `To: ${item.label}`,
    `Subject: Late settlement of a deposit claim. Death of ${blank(f.personName, "name")}`,
    "",
    `${TYPES.bank.refLabel}: ${blank(f.ref, "number")}`,
    "",
    `You received all the documents for this claim on ${longDate(clock.from)}. Under paragraph 31 of the Reserve Bank of India (Settlement of Claims in respect of Deceased Customers of Banks) Directions, 2025, it was to be settled by ${longDate(clock.due)}.`,
    "",
    "Please:",
    "1. settle the claim now;",
    "2. tell me in writing the reasons for the delay;",
    "3. where the delay is the bank's, pay interest on the amount due for the period of delay, at not less than the Bank Rate plus 4% a year, as paragraph 33 requires.",
    "",
    blank(f.yourName, "your name"),
    ...(f.relation ? [`Relationship: ${f.relation}`] : []),
    ...(f.yourPhone ? [`Phone: ${f.yourPhone}`] : []),
  ].join("\n");
}

export function writeLetter(item, record, today) {
  const f = onlyWhatTheyNeed(item.type, record);
  const lines = [
    longDate(today),
    "",
    `To: ${item.label}`,
    `Subject: Death of ${blank(f.personName, "name")}`,
    "",
    `I am writing to tell you that ${blank(f.personName, "name")} has died${f.diedOn ? `, on ${longDate(f.diedOn)}` : ""}.`,
    `${TYPES[item.type].refLabel}: ${blank(f.ref, "number")}`,
  ];
  if (f.registrationNo) lines.push(`Death registration number: ${f.registrationNo}`);
  lines.push("", ...ASK[item.type](item), "");
  if (item.type !== "aadhaar") {
    lines.push(blank(f.yourName, "your name"));
    if (f.relation) lines.push(`Relationship: ${f.relation}`);
    if (f.yourPhone) lines.push(`Phone: ${f.yourPhone}`);
  }
  return lines.join("\n");
}
