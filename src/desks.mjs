// Three invented organisations. Facts here are sample data; the page and agents say so.
export const DESKS = [
  {
    id: "bank", network: "sahyadri_bank_desk", front: "bereavement_officer", name: "Sahyadri Bank", kind: "bank",
    offers: "closing accounts and paying out deposits after a customer has died",
    facts: {
      desk: "Bereavement desk, Mondays to Fridays, 10:00 to 15:00, any branch. No token needed.",
      firstStep: "Bring one certified copy of the death certificate. We stop cards and standing instructions the same day.",
      withNominee: "RBI claim form Annex I-A, the death certificate, and the nominee's identity and address proof.",
      withoutNominee: "RBI claim form Annex I-B, the death certificate, claimants' identity proofs, indemnity bond Annex I-C, no-objection letters Annex I-D from other heirs, and a legal heir certificate or Annex I-E declaration. Above ₹15 lakh, please call the desk first.",
      phoneNumber: "Online claims send a sign-in code to the customer's registered mobile number, so please keep it active until we have paid.",
      timing: "Within 15 calendar days of receiving all documents.",
      cannot: "We cannot tell anyone a balance before the claim form is filed.",
    },
    ask: "What do you need when a customer without a nominee has died?",
  },
  {
    id: "insurer", network: "deepam_life_desk", front: "claims_companion", name: "Deepam Life", kind: "life insurer",
    offers: "life insurance claims after a policyholder has died",
    facts: {
      desk: "Claims desk, every day, 09:00 to 18:00.",
      firstStep: "Tell us the policy number. A claim can be opened before you have the death certificate.",
      withNominee: "Our claim form, the death certificate, the original policy, and the nominee's identity and bank proof.",
      withoutNominee: "The same papers, plus a legal heir or succession certificate.",
      phoneNumber: "We contact the claimant, not the policyholder's number, so it does not need to stay active for us.",
      timing: "We tell you within 2 working days if a paper is missing.",
      cannot: "We cannot give the policy amount to anyone but the nominee or legal heir.",
    },
    ask: "Can I open a claim before I have the death certificate?",
  },
  {
    id: "phone", network: "nila_mobile_desk", front: "number_keeper", name: "Nila Mobile", kind: "phone company",
    offers: "transferring or closing a mobile number after its owner has died",
    facts: {
      desk: "Any Nila store, every day, 10:00 to 20:00.",
      firstStep: "Do not let the plan lapse. Recharge it as usual while you sort out other matters; you do not need to tell us first.",
      withNominee: "Mobile numbers have no nominee. A family member can ask for the transfer.",
      withoutNominee: "The death certificate, your identity proof, and proof of relationship.",
      phoneNumber: "After a transfer the number keeps working on a new SIM. After a closure it is gone and may be given to someone else after 90 days.",
      timing: "Transfer takes up to 2 working days. Text messages may stop for up to 24 hours.",
      cannot: "We cannot read out or forward old messages.",
    },
    ask: "What happens to messages while a number is being transferred?",
  },
];
