// Turns one family's case into an ordered plan. Pure functions: no page, no AI, no clock.
import { TYPES, papersFor } from "./rules.js";

const DAY = 86400000;
export const BANK_DAYS = 15;

export function addDays(iso, days) {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}

const TITLES = {
  bank: (i) => `Claim the money at ${i.label}`,
  insurance: (i) => `Claim the policy at ${i.label}`,
  cover: (i) => `Claim the ₹2 lakh cover: ${i.label}`,
  employer: (i) => `Ask ${i.label === TYPES.employer.name ? "the employer" : i.label} for what is owed`,
  fund: (i) => `Claim the investment at ${i.label}`,
  shares: (i) => `Claim the shares: ${i.label}`,
  pension: (i) => `Claim or continue the pension account: ${i.label}`,
  savings: (i) => `Claim the savings: ${i.label}`,
  general: (i) => `Check the policy at ${i.label}`,
  locker: (i) => `Open the locker at ${i.label}`,
  loan: (i) => `Ask ${i.label} if the loan was insured`,
  epf: () => "Claim provident fund, pension and insurance from EPFO",
  tax: () => "Register as legal heir with Income Tax",
  aadhaar: () => "Report the death to Aadhaar",
  mobile: (i) => `Transfer the number at ${i.label}`,
};

/** Build the ordered steps. Each step has state "done", "ready" or "waiting". */
export function buildPlan(theCase, today) {
  const { items, done } = theCase;
  const steps = [];
  const certificate = "certificate";
  steps.push({
    id: "register",
    title: "Register the death",
    needs: [],
    papers: ["Hospital or doctor's certificate of death", "Identity proof of the person who died"],
    note: "Free within 21 days. Later is still possible, with a fee and more paperwork.",
    source: "crs",
    due: theCase.diedOn ? addDays(theCase.diedOn, 21) : null,
    kind: "rule",
  });
  steps.push({
    id: certificate,
    title: `Get ${items.length + 2} certified copies of the death certificate`,
    needs: ["register"],
    papers: [],
    note: `One for each of the ${items.length} organisations here, and two spare.`,
    source: null,
    due: null,
    kind: "advice",
  });
  const money = items.filter((i) => TYPES[i.type].money);
  const rank = ["cover", "bank", "insurance", "employer", "epf", "locker", "fund", "shares", "pension", "savings", "general", "loan", "tax", "aadhaar", "mobile"];
  const sorted = [...items].sort((a, b) => rank.indexOf(a.type) - rank.indexOf(b.type));
  for (const item of sorted) {
    const needs = [certificate];
    const late = !TYPES[item.type].money;
    if (late) needs.push(...money.map((i) => i.id));
    if (item.type === "mobile") needs.push(...items.filter((i) => i.type === "aadhaar").map((i) => i.id));
    steps.push({
      id: item.id,
      itemId: item.id,
      type: item.type,
      label: item.label,
      // RBI directions, paragraph 31: 15 calendar days from the day the last paper arrives.
      clock: item.handedIn ? { from: item.handedIn, due: addDays(item.handedIn, BANK_DAYS) } : null,
      title: TITLES[item.type](item),
      needs,
      ...papersFor(item),
      due: null,
      kind: late ? "advice" : "rule",
      why: item.type === "mobile"
        ? "Last, on purpose. If the number is closed, or stops working during a transfer, sign-in codes for the other claims can be lost."
        : item.type === "aadhaar"
          ? "After the money claims, in case one of them still has to check this Aadhaar."
          : null,
    });
  }
  const finished = new Set(done);
  for (const step of steps) {
    step.waitingFor = step.needs.filter((n) => !finished.has(n));
    step.state = finished.has(step.id) ? "done" : step.waitingFor.length ? "waiting" : "ready";
    if (step.clock) step.clock.daysLeft = daysBetween(today, step.clock.due);
    step.daysLeft = step.due && step.state !== "done" ? daysBetween(today, step.due) : null;
  }
  return steps;
}

// What a family can still do when a step was taken too early. Afterword's advice.
const RECOVER = {
  mobile: "Ask the phone company today whether the closure can be undone. Until then, make the open claims in person at a branch or office, and tell each one that the old number no longer works, so that no code goes to it.",
  aadhaar: "Tell each organisation with an open claim that the Aadhaar has been reported, and ask which other identity proof it accepts.",
};

/** Say what goes wrong if this step is done now. Changes nothing. */
export function whatIf(theCase, stepId, today) {
  const steps = buildPlan(theCase, today);
  const step = steps.find((s) => s.id === stepId);
  if (!step) return { ok: false, reason: "That step is not in the plan." };
  if (step.state === "done") return { ok: true, step: step.title, safe: true, consequences: ["This is already done."] };
  const open = step.waitingFor.map((id) => steps.find((s) => s.id === id));
  if (!open.length) return { ok: true, step: step.title, safe: true, consequences: ["Nothing else is waiting on this. It is safe to do now."] };
  let consequences;
  if (step.type === "mobile") {
    const claims = open.filter((s) => s.type).map((s) => s.title);
    consequences = claims.length ? [`If the number is closed, or stops working during the transfer, you could lose sign-in codes for what is still open: ${claims.join("; ")}.`] : [];
    if (open.some((s) => s.id === "certificate")) consequences.unshift("The phone company will ask for the death certificate, which you do not have yet.");
  } else if (step.type === "aadhaar") {
    consequences = open.length ? [`These are still open and may need the Aadhaar number to be active: ${open.map((s) => s.title).join("; ")}.`] : [];
  } else {
    consequences = open.map((s) => `"${s.title}" has to come first.`);
  }
  return { ok: true, step: step.title, safe: false, consequences, recover: RECOVER[step.type] };
}

// 2026-12-21 becomes "21 December 2026".
export const longDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
