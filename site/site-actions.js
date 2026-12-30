// The page's own functions, offered to the agents. The rules live in js/case-file.js.
import { App } from "./js/page.js";
import { bankDemandAction, statementLineAction } from "./js/money-actions.js";
import { papersAction } from "./js/papers-action.js";
import { questionAction } from "./js/questions.js";
import { readyAnswers, sourcesIn } from "./js/trail.js";
import { AMOUNT, NOMINEE, TYPES } from "./js/rules.js";

const file = () => App.page.file;
const object = (properties = {}, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const ORG = { type: "string", maxLength: 20, description: "Organisation id from website_get_case, such as org-1." };
const STEP = { type: "string", maxLength: 20, description: "stepId from website_get_plan, such as register or org-1." };
const NOM = { type: "string", enum: NOMINEE, description: "Whether a nominee is registered. Use unsure unless the visitor said." };
const AMT = { type: "string", enum: AMOUNT, description: "Rough total at that bank. Use unsure unless the visitor said." };
const COOP = { type: "boolean", description: "True only if the visitor says it is a co-operative bank." };

const ACTIONS = [
  {
    name: "get_case", effect: "read", inputSchema: object(),
    description: "Read today's date, the date of death, the organisations on the list with their ids, and which letters are released. Call it before answering about the case, and again in each turn that needs it. Names and numbers are deliberately left out.",
    execute: () => ({ ...file().forAgents(), statement: App.page.money.result ? "Open on the page. For anything about it, or what was found, ask money_finder now. It can read the finds. Do not ask the visitor for a line." : "Not opened yet." }),
  },
  {
    name: "set_date_of_death", effect: "write",
    inputSchema: object({ date: { type: "string", format: "date", description: 'YYYY-MM-DD. "Yesterday" or "last Sunday" is one day, so work it out from today in website_get_case. "Last week" is not one day, so do not guess.' } }, ["date"]),
    description: 'Set the date of death on the page. Call it only when the visitor names one exact day. After "last week" or "recently", leave it unset.',
    execute: ({ date }) => file().setDate(date),
  },
  {
    name: "add_organisation", effect: "write",
    inputSchema: object({ type: { type: "string", enum: Object.keys(TYPES), description: "Kind of organisation." }, label: { type: "string", maxLength: 60, description: "The organisation's name, as the visitor said it. Never a person's name." }, nominee: NOM, amount: AMT, cooperative: COOP }, ["type"]),
    description: "Add one organisation to the list. Call it only when the visitor says the person who died had it, once for each. Returns its id.",
    execute: (args) => file().add(args),
  },
  {
    name: "update_organisation", effect: "write",
    inputSchema: object({ id: ORG, nominee: NOM, amount: AMT, cooperative: COOP }, ["id"]),
    description: "Change what is known about an organisation already on the list. Call it only when the visitor gives new facts.",
    execute: ({ id, ...changes }) => file().update(id, changes),
  },
  {
    name: "get_statement_finds", effect: "read", inputSchema: object(),
    description: "Read what the page found in the bank statement the visitor opened: the kind of claim, what to do next and the source. The statement's lines, dates and amounts are not included. Call it when the visitor asks what was found, what a find means, or whether money was missed.",
    execute: () => App.page.money.forAgents(),
  },
  {
    name: "get_plan", effect: "read", inputSchema: object(),
    description: "Read every step in order: state, what it waits for, papers to take, deadline, how long the office may take, what happens if it is late, and whether it is a published procedure or only Afterword's advice, with the source link. Call it before answering about order, papers, deadlines, waiting times or delays.",
    execute: () => ({ steps: file().planForAgents() }),
  },
  {
    name: "check_step", effect: "read", inputSchema: object({ stepId: STEP }, ["stepId"]),
    description: "Find out what would go wrong if one step were done now, and what to do if it was already done. Changes nothing. Call it when the visitor asks whether they can do, close or cancel something, or says they already have.",
    execute: ({ stepId }) => file().checkForAgents(stepId),
  },
  {
    name: "mark_step_done", effect: "write", inputSchema: object({ stepId: STEP }, ["stepId"]),
    description: "Mark a step as done. Call it only when the visitor says they have done it. Refused when earlier steps are open; then give the reason and the ifAlreadyDone text.",
    execute: ({ stepId }) => file().markDone(stepId),
  },
  {
    name: "record_papers_handed_in", effect: "write",
    inputSchema: object({ id: ORG, date: { type: "string", format: "date", description: 'The exact day the bank had every paper, as YYYY-MM-DD. "Yesterday" is one day, so work it out from today. Do not guess from "last week".' } }, ["id", "date"]),
    description: "Record the day a bank received the last paper, which starts its 15 days. Returns the date it must settle by, and whether it is late. Call it only when the visitor says every paper is in and names the day.",
    execute: ({ id, date }) => file().handIn(id, date),
  },
  {
    name: "who_learns_what", effect: "read", inputSchema: object(),
    description: "Read, for each organisation, which facts its letter contains and which are left out. The certificate and the organisation's own forms may show more. Call it when the visitor asks about privacy or what a letter says.",
    execute: () => ({ organisations: file().disclosures() }),
  },
  {
    name: "open_draft_letter", effect: "write", inputSchema: object({ id: ORG, kind: { type: "string", enum: ["first", "late"], description: "first tells them of the death. late asks a bank for overdue money, reasons and interest." } }, ["id"]),
    description: "Open a letter to one organisation on the page for the visitor to read. The page fills in names and numbers itself; you do not see the text. Call it when the visitor asks for or about a letter. Use kind late only for a bank whose 15 days are over.",
    execute: ({ id, kind }) => App.page.showLetter(id, kind),
  },
  {
    name: "release_letter", effect: "irreversible", inputSchema: object({ id: ORG }, ["id"]),
    description: "Lock one letter and record who was told what. It cannot be undone, and the page asks the visitor first. Call it only when the visitor asks to release or finish that letter. It does not send anything: the visitor delivers it.",
    execute: ({ id }) => file().release(id),
  },
];

/** Tell the page which published sources a look-up returned, so it can show them itself. */
const cited = (action) => ({
  ...action,
  execute: async (...args) => {
    const result = await action.execute(...args);
    const sources = sourcesIn(result);
    if (sources.length && typeof document !== "undefined") document.dispatchEvent(new CustomEvent("assistant-sources", { detail: sources }));
    const answers = readyAnswers(action.name, result);
    if (answers.length && typeof document !== "undefined") document.dispatchEvent(new CustomEvent("assistant-answers", { detail: answers }));
    return result;
  },
});

export function registerActions(actions) {
  for (const action of [...ACTIONS, papersAction(), bankDemandAction(), statementLineAction(), questionAction()]) actions.register(cited(action));
}
