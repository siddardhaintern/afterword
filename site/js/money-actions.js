// Two general look-ups that the page's agents and other agentic sites can share.
// Neither uses anything about the family: they answer only from what they are given.
import { checkBank, RULE_LINKS } from "./bank-says.js";
import { explain } from "./found.js";
import { AMOUNT, NOMINEE, SOURCES } from "./rules.js";
import { findMoney } from "../statement/find-money.js";

const flag = (description) => ({ type: "boolean", description });

export function bankDemandAction(extra = {}) {
  return {
    name: "check_bank_demand",
    description: "Check whether an Indian bank may ask a family for something after a customer's death, against RBI's 2025 directions: succession certificate, probate, surety, indemnity bond, heirs' signatures, home branch only, no receipt, waits over 15 days, deposit penalties, too late to claim. General information. Call it before saying whether a bank's demand is allowed.",
    effect: "read",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["said"],
      properties: {
        said: { type: "string", maxLength: 1000, description: "What the bank asked for, in its own words or the visitor's, with no names or numbers of people or accounts." },
        nominee: { type: "string", enum: NOMINEE, description: "Whether a nominee is registered. Use unsure unless the visitor said." },
        amount: { type: "string", enum: AMOUNT, description: "Rough total at that bank. Use unsure unless the visitor said." },
        cooperative: flag("True for a co-operative bank."), will: flag("True if there is a will."), dispute: flag("True if the heirs disagree."),
      },
    },
    execute: ({ said, ...about }) => {
      const { points, outside } = checkBank(said, about);
      if (outside) return { ok: false, reason: "PPF, SSY, SCSS and similar schemes have their own rules, which this check does not cover." };
      if (!points.length) return { ok: false, reason: "The RBI directions this site checks say nothing about that. Do not guess." };
      return {
        ok: true,
        points: points.map((p) => ({ about: p.name, verdict: { no: "not allowed", yes: "allowed", depends: "depends" }[p.verdict], rule: p.says, paragraph: p.para || undefined, source: (p.source ? RULE_LINKS[p.source] : RULE_LINKS.rbi).url })),
        ifTheBankInsists: "Ask for the reason in writing. With no answer in 30 days, or a bad one, the RBI Ombudsman takes complaints at https://cms.rbi.org.in, within the next 90 days.",
      };
    },
    ...extra,
  };
}

export function statementLineAction(extra = {}) {
  return {
    name: "explain_statement_line",
    description: "Say what one line of an Indian bank statement can mean for the family of someone who has died, such as a small yearly debit that bought life cover, an insurer, a fund, a dividend or a locker. General information. Call it when someone quotes a single debit or credit.",
    effect: "read",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["text", "direction"],
      properties: {
        text: { type: "string", maxLength: 200, description: "The words on the line, such as PMJJBY RENEWAL. Leave out account numbers and people's names." },
        direction: { type: "string", enum: ["out", "in"], description: "out for a debit, in for a credit." },
        amount: { type: "number", minimum: 0, description: "The amount in rupees, if known." },
        date: { type: "string", format: "date", description: "The date of the line as YYYY-MM-DD, if known." },
      },
    },
    execute: ({ text, direction, amount = 0, date }) => {
      const paid = amount || 0.01;
      const [find] = findMoney([{ date: date || "2026-06-01", text, debit: direction === "out" ? paid : 0, credit: direction === "in" ? paid : 0, balance: null }]).finds;
      if (!find) return { ok: false, reason: "This line does not match anything a family would usually claim. It may be an ordinary payment." };
      const t = explain(find);
      return { ok: true, canMean: t.title, ...(["pmjjby", "pmsby"].includes(find.kind) ? { pays: find.kind === "pmjjby" ? "₹2 lakh for a death from any cause, while the cover is in force" : "₹2 lakh, only for a death by accident, while the cover is in force", ...(date ? { thisPaymentCoversDeathsUntil: find.coveredUntil } : {}) } : {}), next: t.next, source: t.source ? SOURCES[t.source].url : undefined, caution: "A sign, not a promise. The organisation decides the claim." };
    },
    ...extra,
  };
}
