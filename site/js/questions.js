// Questions many families ask, each answered from a source we have read. The page shows
// them without any AI, and the assistant looks them up instead of answering from memory.
// "advice" is Afterword's own suggestion, and is always labelled that way.
import { SOURCES } from "./rules.js";

export const QUESTIONS = {
  atm_card_or_upi: {
    ask: "Can I use their ATM card, PIN or UPI?",
    answer: "Better not to. Banks close the card and stop withdrawals once they know of a death, and the money then goes out through a claim. One bank's published policy says it does this at once, to prevent misuse.",
    advice: "Tell the bank, and ask what it can pay soonest. In a joint account that is payable to the survivor, the survivor has a simple claim.",
    sources: ["cardPolicy"],
  },
  joint_account: {
    ask: "It was a joint account. What does the other holder need?",
    answer: "If the account says \"either or survivor\", \"former or survivor\" or similar, the survivor needs only three things: the claim form in Annex I-A, the death certificate, and their own identity and address proof. The bank may not ask for a succession certificate, a bond or a surety, whatever the amount (paragraph 9). A nominee has no claim while another holder is alive (paragraph 8). Without such words, the money goes to the survivor and the legal heirs together.",
    advice: "Ask the bank which words are on the account. They are often on the passbook or the account opening form.",
    sources: ["rbi", "sbiFaq"],
  },
  nominee_and_heirs: {
    ask: "Does the nominee get to keep all the money?",
    answer: "For a bank deposit, no. The bank pays the nominee as a trustee of the legal heirs, and must say so in writing. Other people's claims against the nominee stay as they are (paragraph 8). Who gets which share depends on the will or on succession law, which this site does not decide.",
    advice: "If the family cannot agree, ask a lawyer before the money is shared out.",
    sources: ["rbi"],
  },
  debts_and_loans: {
    ask: "Do we have to pay their loans and card bills?",
    answer: "When a court order for a debt is enforced against someone's legal representative, they are liable only up to the property of the person who died that has come to them (section 50, Code of Civil Procedure). This is not about a loan you signed for yourself, as a co-borrower or guarantor.",
    advice: "Before anyone pays or signs, ask the lender in writing for the balance and whether the loan was insured.",
    sources: ["cpc50"],
  },
  old_or_unclaimed_account: {
    ask: "We found a very old passbook. Is the money gone?",
    answer: "No. After ten years or more without a claim, a deposit moves to a fund at RBI, but it still belongs to the customer. There is no time limit for the customer or the legal heirs. You claim it from the bank itself.",
    advice: "Search RBI's UDGAM portal, https://udgam.rbi.org.in, then take the passbook to any branch of that bank.",
    sources: ["yourMoney"],
  },
  lost_policy_papers: {
    ask: "We cannot find the insurance policy papers.",
    answer: "Do not give up the claim. LIC lists the original policy document among the papers for a death claim, so tell the branch it is lost and ask what it accepts instead. For a duplicate policy, LIC asks for a notarised indemnity bond, proof of identity and address, and a fee.",
    advice: "Look for the policy number on premium receipts, bank statements and messages. Ask for the branch's answer in writing. Other insurers have their own lists.",
    sources: ["licClaim", "licDuplicate"],
  },
  provident_fund_number: {
    ask: "We do not know their provident fund number (UAN).",
    answer: "This site has no published rule for finding a UAN after a death.",
    advice: "Ask the employer, and look at old salary slips. The employer can also tell you which EPFO office holds the account. Then claim all three: savings, pension and insurance.",
    sources: [],
  },
  no_idea_what_they_had: {
    ask: "We do not know what accounts or policies they had.",
    answer: "There are free official searches: UDGAM for bank deposits, Bima Bharosa for insurance, MF Central for mutual funds, and the IEPF Authority for old shares and dividends. The government's unclaimed assets portal links them.",
    advice: "Open their bank statement at the top of this page first. Small yearly payments often point to a policy.",
    sources: ["yourMoney", "unclaimed", "mfcentral"],
  },
  heirs_disagree: {
    ask: "The heirs do not agree. What will the bank do?",
    answer: "With a dispute, the bank settles on a court paper: probate, a letter of administration, a succession certificate or a court order. If a court has stopped the payment, the bank must wait. It may not ask for a surety from someone else (paragraph 11).",
    advice: "A signed agreement between the heirs can avoid this. A lawyer can help you write one.",
    sources: ["rbi"],
  },
  child_nominee: {
    ask: "The nominee is a child.",
    answer: "SBI says that the person whom the account holder appointed to act for the child hands in the claim papers, until the child is an adult.",
    advice: "Ask your bank who was named for the child on the nomination form. Other banks may word this differently.",
    sources: ["sbiFaq"],
  },
  died_abroad: {
    ask: "They died in another country.",
    answer: "An Indian bank must accept a foreign proof of death if it is certified there in one of these ways: by an overseas branch of an Indian bank, by a foreign bank that works with Indian banks, by a magistrate, judge or notary, by the Indian Embassy or Consulate, or with an apostille (paragraph 36).",
    advice: "Get several certified copies before you travel home.",
    sources: ["rbi"],
  },
  missing_person: {
    ask: "The person is missing, not known to have died.",
    answer: "The family needs a court order declaring the death, which takes the place of the death certificate. For less than ₹1 lakh at a bank, the police report (FIR) and the police's non-traceable report are enough. A bank may set a higher limit (paragraph 15).",
    advice: "",
    sources: ["rbi"],
  },
  late_death_registration: {
    ask: "The death was never registered, or it is very late.",
    answer: "It can still be registered. Since 1 October 2026, a report made after one year but within two years needs an order from a District Magistrate, a Sub-Divisional Magistrate or an Executive Magistrate they authorise. After two years it needs an order from a Judicial Magistrate of the first class. There is a fee.",
    advice: "Start at the registrar's office for the place where the death happened, and ask for its list of papers.",
    sources: ["lateRegistration", "lateInForce"],
  },
  money_that_arrives_later: {
    ask: "What if a salary or refund arrives after the account is settled?",
    answer: "The bank must send it back to the payer, marked \"Account holder deceased\", and tell the nominee, survivor or heirs (paragraph 12).",
    advice: "Give the payer your own details early, so that it can pay the right person.",
    sources: ["rbi"],
  },
  complain_about_a_bank: {
    ask: "The bank will not listen. Where do we complain?",
    answer: "Write to the bank first. If there is no answer in 30 days, or a bad one, complain to the RBI Ombudsman at https://cms.rbi.org.in, within the next 90 days.",
    advice: "Keep a copy of your letter and the bank's acknowledgment.",
    sources: ["ombudsman"],
  },
};

export function questionAction(extra = {}) {
  return {
    name: "answer_common_question",
    description: "Read checked answers to questions families in India ask after a death, with sources: using the ATM card or UPI, joint accounts, whether a nominee keeps the money, debts and loans, old or unclaimed accounts, lost policy papers, unknown PF number, not knowing what they had, heirs who disagree, a child nominee, a death abroad, a missing person, late registration, money that arrives later, complaints. General information. Call it before saying anything on these. Not for a paper, a wait or a visit that a bank demands: check_bank_demand answers that.",
    effect: "read",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["topics"],
      properties: { topics: { type: "array", minItems: 1, maxItems: 3, items: { type: "string", enum: [...Object.keys(QUESTIONS), "none_of_these"] }, description: "The topics that fit the question, best first. Usually one. If none truly fits, none_of_these." } },
    },
    execute: ({ topics }) => {
      const known = [...new Set(topics)].filter((t) => Object.hasOwn(QUESTIONS, t));
      if (!known.length) return { ok: false, reason: "This site has no checked answer for that. Tell the visitor so in plain words, suggest who could help, such as a lawyer or a tax adviser, and do not guess." };
      return { ok: true, answers: known.map((t) => ({ question: QUESTIONS[t].ask, answer: QUESTIONS[t].answer, ourAdvice: QUESTIONS[t].advice || undefined, sources: QUESTIONS[t].sources.map((s) => SOURCES[s]) })) };
    },
    ...extra,
  };
}
