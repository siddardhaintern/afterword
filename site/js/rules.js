// What Indian organisations ask for after a death, with the source of each rule.
// kind "rule" is published by the authority named. kind "advice" is Afterword's own
// suggestion about order, and the page always labels it that way.

export const SOURCES = {
  rbi: {
    label: "RBI directions on claims of deceased customers, 26 Sep 2025",
    url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12901&Mode=0",
  },
  crs: { label: "Civil Registration System", url: "https://dc.crsorgi.gov.in/" },
  uidai: { label: "UIDAI, reporting a death in the family", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2194626" },
  epfo: { label: "EPFO", url: "https://www.epfindia.gov.in/" },
  tax: {
    label: "Income Tax Department, register as legal heir",
    url: "https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/register-legal-heir",
  },
};

Object.assign(SOURCES, {
  pmjjby: { label: "PMJJBY claims procedure", url: "https://www.Kotak.com/content/dam/Kotak/form/Revised-claims-procedure-PMJJBY.pdf" },
  pmsby: { label: "PMSBY claims procedure", url: "https://www.Kotak.com/content/dam/Kotak/form/Revised-claim-procedure-PMSBY.pdf" },
  edli: { label: "EPFO, insurance scheme for employees (EDLI)", url: "https://pmvbry.epfindia.gov.in/insurance-scheme-edli" },
  apy: { label: "PFRDA circular on claims after a death under APY", url: "https://pfrda.org.in/documents/33652/151384/Simplification+of+withdrawal+process+under+APY-Death+Cases.pdf" },
  mfcentral: { label: "MF Central, the mutual funds' shared portal", url: "https://www.mfcentral.com" },
  unclaimed: { label: "Government portal for unclaimed deposits, insurance, shares and funds", url: "https://www.unclaimedassetsportal.in" },
  yourMoney: { label: "Government note on unclaimed money, 26 December 2025", url: "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/dec/doc20251226745501.pdf" },
  cardPolicy: { label: "Deutsche Bank India, policy on claims after a death", url: "https://www.deutsche.bank.in/dam/india/pdf/policy-on-operational-procedure-for-settlement-of-claims-of-deceased-depositors-and-return-of-articles-in-safe-deposit-lockers-and-demat-account.pdf" },
  sbiFaq: { label: "SBI, questions about accounts after a death", url: "https://sbi.bank.in/web/faq-s/faq-deceased-accounts" },
  cpc50: { label: "Code of Civil Procedure, section 50", url: "https://www.advocatekhoj.com/library/bareacts/codeofcivilprocedure/50.php" },
  licClaim: { label: "LIC, papers for a claim", url: "https://licindia.in/claims-settlement-requirements" },
  licDuplicate: { label: "LIC, duplicate policy", url: "https://licindia.in/policy-conditions" },
  lateRegistration: { label: "Registration of Births and Deaths (Amendment) Act, 2026", url: "https://www.livelaw.in/pdf_upload/2026/08/07/registraton-of-birth-and-deaths-act-692315.pdf" },
  lateInForce: { label: "News report: the 2026 Act applies from 1 October 2026", url: "https://www.deccanchronicle.com/nation/births-deaths-amendment-act-comes-into-force-stricter-norms-for-late-registration-1992165" },
  ombudsman: { label: "RBI Ombudsman, frequently asked questions, July 2026", url: "https://www.rbi.org.in/commonman/Upload/English/FAQs/PDFs/RBIOS01072026.pdf" },
});

export const TYPES = {
  bank: { name: "Bank", refLabel: "Last 4 digits of the account", money: true },
  insurance: { name: "Life insurer", refLabel: "Policy number", money: true },
  cover: { name: "Government life or accident cover", refLabel: "Last 4 digits of the bank account", money: true },
  epf: { name: "Provident fund (EPFO)", refLabel: "UAN", money: true },
  employer: { name: "Employer", refLabel: "Employee number", money: true },
  fund: { name: "Mutual fund", refLabel: "Folio number", money: true },
  shares: { name: "Shares or broker", refLabel: "Demat account number", money: true },
  pension: { name: "Pension savings (APY or NPS)", refLabel: "Pension account number (PRAN)", money: true },
  savings: { name: "PPF or post office savings", refLabel: "Account number", money: true },
  general: { name: "Health, motor or other insurer", refLabel: "Policy number", money: true },
  locker: { name: "Bank locker", refLabel: "Locker number", money: true },
  loan: { name: "Lender", refLabel: "Loan number", money: true },
  tax: { name: "Income tax", refLabel: "PAN", money: true },
  aadhaar: { name: "Aadhaar (UIDAI)", refLabel: "Last 4 digits of Aadhaar", money: false },
  mobile: { name: "Phone company", refLabel: "Mobile number", money: false },
};

export const NOMINEE = ["yes", "no", "unsure"];
export const AMOUNT = ["under_5_lakh", "5_to_15_lakh", "over_15_lakh", "unsure"];

const DEATH_CERT = "Death certificate";
const HEIRS = ["Indemnity bond, Annex I-C, signed by the claimants", "No-objection letter, Annex I-D, from heirs who are not claiming", "Legal heir certificate, or a declaration, Annex I-E, by someone who knows the family"];

// RBI directions, paragraphs 7(h), 9, 10, 29, 31 and 33.
const BANK_TIMING = "When you hand in the last paper, ask for a written confirmation that the bank has everything (paragraph 29). The bank must then settle within 15 calendar days (paragraph 31). If the bank causes a delay, it must give you the reasons and pay interest of at least the Bank Rate plus 4% a year (paragraph 33).";

function bankPapers(item) {
  if (item.nominee === "yes") {
    return {
      papers: ["Claim form, Annex I-A", DEATH_CERT, "The nominee's identity and address proof"],
      note: "With a nominee, the bank may not ask for a succession certificate, probate or an indemnity bond, whatever the amount (paragraph 9).",
    };
  }
  if (item.nominee !== "no") {
    return {
      papers: [DEATH_CERT],
      note: "First ask the bank whether a nominee is registered. The rest of the list depends on the answer.",
    };
  }
  const base = ["Claim form, Annex I-B", DEATH_CERT, "Each claimant's identity and address proof"];
  const limit = item.cooperative ? "₹5 lakh" : "₹15 lakh";
  const below = item.amount === "under_5_lakh" || (item.amount === "5_to_15_lakh" && !item.cooperative);
  if (item.amount === "unsure" || !item.amount) {
    return {
      papers: [...base, ...HEIRS],
      note: `This is the list up to ${limit}, with no will and no dispute (paragraph 10a). Ask for the total balance with interest: above that limit the bank can ask for a succession certificate or a surety.`,
    };
  }
  if (below) {
    return {
      papers: [...base, ...HEIRS],
      note: `Below the ${limit} limit, the bank may not ask for a third person to stand surety (paragraph 10a). This assumes no will and no dispute.`,
    };
  }
  return {
    papers: [...base, "Succession certificate; or a legal heir certificate or sworn affidavit, together with Annexes I-C and I-D"],
    note: `Above the ${limit} limit, the bank may also ask for a surety unless you bring a succession certificate (paragraph 10b). This assumes no will and no dispute.`,
  };
}

export function papersFor(item) {
  switch (item.type) {
    case "bank":
      return { ...bankPapers(item), timing: BANK_TIMING, source: "rbi" };
    case "insurance":
      return { papers: [DEATH_CERT, "Policy document", "The insurer's claim form", "The nominee's identity and bank proof"], note: "Insurers differ. Ask yours for its exact list.", source: null };
    case "epf":
      return { papers: [DEATH_CERT, "One composite claim form for deaths, covering Forms 20 (savings), 10D (pension) and 5IF (insurance)", "Claimant's identity proof and cancelled cheque"], note: "Ask for all three benefits: families often claim the savings and miss the pension or the insurance.", source: "epfo" };
    case "cover": {
      const accident = /accident|pmsby|suraksha/i.test(item.label);
      return {
        papers: ["Claim-cum-discharge form, from the bank", accident ? "Proof that the death was due to an accident" : DEATH_CERT, "Aadhaar and PAN of the person who died, and yours", "Your bank passbook, first two pages, or a cancelled cheque", "If there is no nominee: a succession or legal heir certificate"],
        note: accident
          ? "Claim it at the bank that took the ₹20. It pays ₹2 lakh only when an accident caused the death."
          : "Claim it at the bank that took the premium. It pays ₹2 lakh for a death from any cause. In the first 30 days after joining, only an accident counts.",
        timing: `The procedure says to claim preferably within 30 days${accident ? " of the accident" : ""}. "Preferably" is not a cut-off, so ask even if you are late.${accident ? "" : " The bank then has 7 days to pass the claim on, and the insurer 7 days to pay."}`,
        source: accident ? "pmsby" : "pmjjby",
      };
    }
    case "employer":
      return { papers: [DEATH_CERT, "Your identity proof and proof of relationship", "A cancelled cheque"], note: "Ask for four things: unpaid salary and leave, gratuity, any group insurance, and the signed forms for the provident fund and its insurance.", source: null };
    case "fund":
      return { papers: ["The fund house's request form for a transfer after death (transmission)", DEATH_CERT, "The nominee's PAN and bank proof, with KYC complete"], note: "One statement by PAN from MF Central can show folios at every fund house, including ones you have not found yet.", source: "mfcentral" };
    case "shares":
      return { papers: ["The broker or depository's transmission form", DEATH_CERT, "The nominee's own demat account details"], note: "Write to the broker if there is one. For a company that paid a dividend, write to its share registrar, whose name is on the company's website.", source: "unclaimed" };
    case "pension":
      return { papers: ["Account closure form for a death", "A copy of the death certificate, checked by the bank branch", "Your identity proof, bank proof and proof of relationship"], note: "For the Atal Pension Yojana before the age of 60, a husband or wife can choose to keep the account going, or take the money that has built up. NPS has its own form.", source: "apy" };
    case "savings":
      return { papers: [DEATH_CERT, "The passbook", "The nominee's identity proof", "The scheme's own claim form"], note: "PPF and other government schemes follow their own rules. RBI's 15-day limit does not cover them (paragraph 6b).", source: "rbi" };
    case "general":
      return { papers: [DEATH_CERT, "The policy, or its number", "Hospital bills, for a health policy"], note: "Ask two things: whether hospital bills can still be claimed, and whether the policy includes accident cover. Motor policies often cover the owner-driver.", source: null };
    case "locker":
      return {
        papers: item.nominee === "yes" ? ["Claim form, Annex I-A", DEATH_CERT, "The nominee's identity and address proof"] : ["Claim form, Annex I-B", DEATH_CERT, "Each claimant's identity and address proof", "No-objection letter, Annex I-D, from heirs who are not claiming", "Legal heir certificate, or a sworn affidavit, Annex I-E"],
        note: "The bank lists the contents in front of you and two outside witnesses. With no dispute and no will, it may not ask for a succession certificate (paragraphs 21 and 23).",
        timing: "Within 15 days of having every paper, the bank must fix a day to open it (paragraph 32). For each day it is late, it owes you ₹5,000 (paragraph 34).",
        source: "rbi",
      };
    case "loan":
      return { papers: [DEATH_CERT, "The loan number"], note: "Before anyone pays, ask in writing for the balance and whether the loan was insured. Loan insurance can clear some or all of it.", source: null };
    case "tax":
      return { papers: [DEATH_CERT, "PAN card of the person who died", "Proof that you are a legal heir"], note: "Register as legal heir on the e-filing portal first. The return covers income up to the date of death.", source: "tax" };
    case "aadhaar":
      return { papers: ["Death registration number, from the certificate", "Your own Aadhaar, to sign in"], note: "Reported on the myAadhaar portal by a family member. Not every state is connected yet.", source: "uidai" };
    case "mobile":
      return { papers: [DEATH_CERT, "Your identity proof", "Proof of relationship; some companies ask for a legal heir certificate"], note: "Ask to transfer the number to you, not to close it.", source: null };
    default:
      throw new Error(`Unknown organisation type: ${item.type}`);
  }
}
