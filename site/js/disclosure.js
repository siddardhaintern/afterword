// Who learns what. Each organisation gets only the facts listed for it here.
// The reusable part is in ../need-to-know/.
import { needToKnow } from "../need-to-know/need-to-know.js";

export const FIELDS = {
  personName: "Name of the person who died",
  diedOn: "Date of death",
  registrationNo: "Death registration number",
  yourName: "Your name",
  relation: "Your relationship",
  yourPhone: "Your phone number",
  ref: "Their own account or policy number",
  nominee: "Whether there is a nominee",
  amount: "How much money is involved",
  others: "Which other organisations you are dealing with",
};

const BASE = ["personName", "diedOn", "yourName", "relation", "yourPhone", "ref"];

const ALLOWED = {
  bank: [...BASE, "registrationNo"],
  insurance: [...BASE, "registrationNo"],
  epf: [...BASE, "registrationNo"],
  ...Object.fromEntries(["cover", "employer", "fund", "shares", "pension", "savings", "general", "locker", "loan"].map((k) => [k, [...BASE, "registrationNo"]])),
  tax: ["personName", "diedOn", "yourName", "relation", "ref"],
  aadhaar: ["personName", "diedOn", "registrationNo", "ref"],
  mobile: ["personName", "yourName", "relation", "yourPhone", "ref"],
};

const rules = needToKnow({ fields: FIELDS, allow: ALLOWED });
export const { learns, withheld, share: onlyWhatTheyNeed, leaks } = rules;
