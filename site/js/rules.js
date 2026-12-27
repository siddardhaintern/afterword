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

export const TYPES = {
  bank: { name: "Bank", refLabel: "Last 4 digits of the account", money: true },
  insurance: { name: "Life insurer", refLabel: "Policy number", money: true },
  epf: { name: "Provident fund (EPFO)", refLabel: "UAN", money: true },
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
