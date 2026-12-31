// What each find from a bank statement means for the family, in plain words.
// The finding itself is in ../statement/find-money.js.
import { longDate } from "./plan.js";

export const rupees = (n) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const paid = (f) => (f.times === 1 ? `one payment, on ${longDate(f.last)}` : `${f.times} payments, the last on ${longDate(f.last)}`);
const at = (f, fallback) => f.who || fallback;

const TEXT = {
  pmjjby: (f) => ({
    title: "Government life cover (PMJJBY)",
    worth: f.needsDate ? `₹2,00,000 if they died by ${longDate(f.coveredUntil)}` : f.state === "strong" ? "₹2,00,000" : "",
    why: f.state === "strong"
      ? `${rupees(f.amount)} a year buys ₹2 lakh of life cover. It pays for a death from any cause, on any day up to ${longDate(f.coveredUntil)}.`
      : `This small yearly debit buys ₹2 lakh of life cover. The last one here paid for deaths up to ${longDate(f.coveredUntil)}, so look for a later one on another account.`,
    next: f.firstMonth ? "It started less than 30 days before the death. In that first month only an accident is covered. Ask the bank whether it was a renewal." : "Ask this bank for the claim form. The procedure says preferably within 30 days, so go soon, but ask even if that has passed.",
    caution: "A payment is a sign of cover, not proof. The bank must confirm it. The cover ends at 55, and pays once even if several accounts were charged.",
    add: [{ type: "cover", label: "PMJJBY life cover" }],
  }),
  pmsby: (f) => ({
    title: "Government accident cover (PMSBY)",
    worth: "₹2,00,000 if it was an accident",
    why: `${rupees(f.amount)} a year buys ₹2 lakh of accident cover${f.state === "strong" ? `, up to ${longDate(f.coveredUntil)}` : `. The last payment here covered up to ${longDate(f.coveredUntil)}`}.`,
    next: "Only if an accident caused the death, ask this bank for the claim form.",
    optional: true,
    add: [{ type: "cover", label: "PMSBY accident cover" }],
  }),
  life: (f) => ({
    title: `Life insurance: ${at(f, "insurer not named")}`,
    why: `${rupees(f.amount)} ${f.every || "paid once here"}: ${paid(f)}. A premium means there is a policy, even if nobody can find the papers.`,
    next: f.state === "lapsed" ? "The payments stopped or bounced before the death. The policy may have lapsed, but some still pay something, so ask." : "Write to the insurer with the name and date of birth. They can find the policy without the original.",
    add: [{ type: "insurance", label: f.who }],
  }),
  employer: (f) => ({
    title: `Employer: ${at(f, "salary paid in")}`,
    worth: f.state === "strong" ? "Up to ₹7,00,000 if in the provident fund" : "",
    why: `Salary arrived ${f.times === 1 ? "once" : `${f.times} times`}, last on ${longDate(f.last)}. Someone who dies while employed and in the provident fund usually has life insurance through it, called EDLI. Families often miss it.`,
    next: "Ask the employer about EDLI insurance, provident fund, family pension, gratuity and unpaid salary.",
    source: "edli",
    add: [{ type: "employer", label: f.who }, { type: "epf" }],
  }),
  account: (f) => ({
    title: `Another account in the same name: ${f.who}`,
    why: `Money moved between this account and one in the same name at another bank: ${paid(f)}.`,
    next: "Tell that bank about the death too, and ask whether there are deposits or a locker.",
    add: [{ type: "bank", label: f.who.replace(/ \(.*$/, "") }],
  }),
  deposit: (f) => ({ title: "Fixed or recurring deposit", why: `This account paid into, or earned from, a deposit: ${paid(f)}. Its money does not show in the balance.`, next: "Ask the bank to list every deposit. Breaking one early after a death should carry no penalty.", source: "rbi", add: [] }),
  fund: (f) => ({ title: at(f, "Mutual fund investment"), why: `${rupees(f.amount)} invested: ${paid(f)}. These units belong to the family now.`, next: "Get one statement of all funds by PAN from MF Central, then ask each fund house for its form.", source: "mfcentral", add: [{ type: "fund", label: f.who }] }),
  shares: (f) => ({
    title: f.payers?.length ? `Shares: ${f.payers.slice(0, 3).join(", ")}${f.payers.length > 3 ? ` and ${f.payers.length - 3} more` : ""}` : f.who ? `Shares: ${f.who}` : "A share account",
    why: `The statement shows ${f.times === 1 ? "a payment" : `${f.times} payments`} of the kind shareholders get or make, the last on ${longDate(f.last)}.`,
    next: "Look for a demat account or old share certificates, and ask for the form to pass the shares on.",
    source: "unclaimed", add: (f.payers?.length ? f.payers.slice(0, 5) : [f.who]).map((label) => ({ type: "shares", label })),
  }),
  apy: (f) => ({ title: "Atal Pension Yojana", why: `A government pension account: ${paid(f)}.`, next: "A husband or wife can keep it going, or take the money that has built up. Otherwise it goes to the nominee.", source: "apy", add: [{ type: "pension", label: "Atal Pension Yojana" }] }),
  nps: (f) => ({ title: "National Pension System", why: `A pension account with its own savings: ${paid(f)}.`, next: "Ask for the death claim form. You will need the pension account number (PRAN), often in an email or SMS.", add: [{ type: "pension", label: "National Pension System" }] }),
  savings: (f) => ({ title: "Government savings scheme", why: `Money moved to or from a scheme such as PPF: ${paid(f)}.`, next: "Look for the passbook, and claim it where the account was opened.", add: [{ type: "savings", label: "PPF or savings scheme" }] }),
  locker: (f) => ({ title: "Bank locker", why: `Locker rent of ${rupees(f.amount)} was paid on ${longDate(f.last)}.`, next: "Look for the key, and ask the bank who the nominee is. If the bank delays past 15 days, it owes ₹5,000 a day.", source: "rbi", add: [{ type: "locker", label: "the bank" }] }),
  general: (f) => ({ title: `Health, motor or other insurance: ${at(f, "insurer not named")}`, why: `${rupees(f.amount)}: ${paid(f)}.`, next: "Ask whether hospital bills can still be claimed, and whether it includes accident cover.", add: [{ type: "general", label: f.who }] }),
  gold: (f) => ({ title: `Gold loan${f.who ? `: ${f.who}` : ""}`, why: `Payments on a gold loan: ${paid(f)}. The lender is holding the family's gold.`, next: "Ask what is owed and by when. If it is not repaid, the gold can be sold at auction.", add: [{ type: "loan", label: f.who || "Gold loan lender" }] }),
  loan: (f) => ({ title: `Loan: ${at(f, "lender not named")}`, why: `Loan payments: ${paid(f)}.`, next: "Before anyone pays, ask whether the loan was insured. Loan insurance can clear some or all of it.", add: [{ type: "loan", label: f.who }] }),
  card: (f) => ({ title: "Credit card", why: `Card bills were paid from here: ${paid(f)}.`, next: "Tell the card company so it stops charging, and ask whether the card came with accident cover.", add: [] }),
  pension: () => ({ title: "Pension paid into this account", why: "A pension arrived here. It stops at death, and the husband or wife may get a family pension instead.", next: "Tell the pension office soon. Money paid after the death has to be returned, so do not spend it.", add: [] }),
  price436: (f) => ({ title: "An unnamed ₹436", why: `₹436 is exactly the yearly price of the ₹2 lakh government life cover. This one, on ${longDate(f.last)}, has no name on it.`, next: "Ask the bank: was this PMJJBY?", source: "pmjjby", add: [] }),
};

/** @returns {{title, why, next, worth, caution, source, add}} */
export const explain = (find) => ({ worth: "", caution: "", source: { pmjjby: "pmjjby", pmsby: "pmsby" }[find.kind] ?? "", ...TEXT[find.kind](find) });
