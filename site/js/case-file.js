// The one shared case. The page's buttons and the agents both call these methods.
import { TYPES, NOMINEE, AMOUNT, SOURCES } from "./rules.js";
import { buildPlan, longDate, whatIf } from "./plan.js";
import { FIELDS, learns, withheld } from "./disclosure.js";
import { ASK, writeLateLetter, writeLetter } from "./letters.js";
import { PARTNERS } from "./partners.js";

const PRIVATE = ["personName", "registrationNo", "yourName", "relation", "yourPhone"];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const refuse = (reason, field) => ({ ok: false, reason, ...(field ? { field } : {}) });

export class CaseFile {
  constructor({ now = () => new Date(), onChange = () => {} } = {}) {
    this.now = now;
    this.onChange = onChange;
    this.reset();
  }

  reset() {
    this.data = { people: {}, diedOn: "", items: [], done: [], ledger: [] };
    this.nextId = 1;
    this.version = (this.version || 0) + 1;
    this.changed();
  }

  // Local calendar date: India is ahead of UTC, so toISOString would be a day behind at night.
  today() {
    const d = this.now();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  }

  changed() {
    this.version += 1;
    this.onChange(this);
  }

  plan() {
    return buildPlan(this.data, this.today());
  }

  item(id) {
    return this.data.items.find((i) => i.id === id);
  }

  setPeople(values) {
    for (const key of PRIVATE) if (key in values) this.data.people[key] = String(values[key]).trim().slice(0, 120);
    this.changed();
    return { ok: true };
  }

  setDate(diedOn) {
    if (diedOn && (!ISO.test(diedOn) || Number.isNaN(Date.parse(diedOn)))) return refuse("Give the date as YYYY-MM-DD.", "diedOn");
    if (diedOn > this.today()) return refuse("That date is in the future.", "diedOn");
    this.data.diedOn = diedOn;
    this.changed();
    return { ok: true, diedOn: diedOn && longDate(diedOn) };
  }

  add({ type, label = "", nominee = "unsure", amount = "unsure", cooperative = false, ref = "" }) {
    if (!TYPES[type]) return refuse("Choose a kind of organisation from the list.", "type");
    if (!NOMINEE.includes(nominee) || !AMOUNT.includes(amount)) return refuse("Choose an answer from the list.", "nominee");
    if (this.data.items.length >= 20) return refuse("This page handles up to 20 organisations.");
    if (["epf", "tax", "aadhaar"].includes(type) && this.data.items.some((i) => i.type === type)) return refuse(`${TYPES[type].name} is already on the list.`, "type");
    const item = { id: `org-${this.nextId++}`, type, label: label.trim().slice(0, 60) || TYPES[type].name, nominee, amount, cooperative: Boolean(cooperative), ref: String(ref).trim().slice(0, 30) };
    this.data.items.push(item);
    this.changed();
    return { ok: true, id: item.id, ...this.publicItem(item) };
  }

  update(id, changes) {
    const item = this.item(id);
    if (!item) return refuse("That organisation is not on the list.", "id");
    if ("nominee" in changes && !NOMINEE.includes(changes.nominee)) return refuse("Choose yes, no or unsure.", "nominee");
    if ("amount" in changes && !AMOUNT.includes(changes.amount)) return refuse("Choose an amount from the list.", "amount");
    for (const key of ["nominee", "amount", "cooperative", "ref"]) if (key in changes) item[key] = changes[key];
    this.changed();
    return { ok: true, ...this.publicItem(item) };
  }

  /** The day a bank had every paper. An empty date clears it. */
  handIn(id, date) {
    const item = this.item(id);
    if (!item) return refuse("That organisation is not on the list.", "id");
    if (item.type !== "bank") return refuse("The 15-day limit is for bank deposits only.", "id");
    if (date && (!ISO.test(date) || Number.isNaN(Date.parse(date)))) return refuse("Give the date as YYYY-MM-DD.", "date");
    if (date > this.today()) return refuse("That date is in the future.", "date");
    if (date && this.data.diedOn && date < this.data.diedOn) return refuse("That date is before the date of death.", "date");
    item.handedIn = date || "";
    this.changed();
    return { ok: true, ...this.clockForAgents(item) };
  }

  clockForAgents(item) {
    const clock = this.plan().find((s) => s.id === item.id)?.clock;
    if (!clock) return {};
    return {
      papersHandedIn: longDate(clock.from),
      bankMustSettleBy: longDate(clock.due),
      bankIsLate: clock.daysLeft < 0,
      ...(clock.daysLeft < 0 ? { daysLate: -clock.daysLeft, whatToDo: "The late-payment letter is ready on the page. It asks for the reasons and the interest." } : { daysLeft: clock.daysLeft }),
    };
  }

  remove(id) {
    if (!this.item(id)) return refuse("That organisation is not on the list.", "id");
    if (this.data.ledger.some((e) => e.itemId === id)) return refuse("A letter to them has been released, so they stay on the record.");
    this.data.items = this.data.items.filter((i) => i.id !== id);
    this.data.done = this.data.done.filter((d) => d !== id);
    this.changed();
    return { ok: true };
  }

  whatIf(stepId) {
    return whatIf(this.data, stepId, this.today());
  }

  /** The family can override the order on the page. Agents cannot. */
  markDone(stepId, { override = false } = {}) {
    const step = this.plan().find((s) => s.id === stepId);
    if (!step) return refuse("That step is not in the plan.", "stepId");
    if (step.state === "done") return { ok: true, step: step.title };
    if (step.state === "waiting" && !override) return { ...refuse(`Not yet. ${this.whatIf(stepId).consequences.join(" ")}`), ifAlreadyDone: `${this.whatIf(stepId).recover || ""} If this has really happened, only the visitor can record it: at "${step.title}" on the page, press "What if I do this now?", then "I have already done it".` };
    this.data.done.push(stepId);
    this.changed();
    return { ok: true, step: step.title };
  }

  undo(stepId) {
    this.data.done = this.data.done.filter((d) => d !== stepId);
    this.changed();
    return { ok: true };
  }

  record(item) {
    return { ...this.data.people, diedOn: this.data.diedOn, ref: item.ref, nominee: item.nominee, amount: item.amount, others: this.data.items.length > 1 ? "yes" : "" };
  }

  letter(id) {
    const item = this.item(id);
    return item ? writeLetter(item, this.record(item), this.today()) : null;
  }

  /** The letter for a bank past its 15 days, or null while it still has time. */
  lateLetter(id) {
    const step = this.plan().find((s) => s.id === id);
    return step?.clock?.daysLeft < 0 ? writeLateLetter(this.item(id), this.record(this.item(id)), step.clock, this.today()) : null;
  }

  /** What a letter says and leaves out, in labels, so an assistant need not guess. */
  letterFacts(id) {
    const item = this.item(id);
    const record = this.record(item);
    const says = learns(item.type);
    return {
      theLetterGives: says.filter((f) => record[f]).map((f) => FIELDS[f]),
      stillBlank: says.filter((f) => !record[f]).map((f) => FIELDS[f]),
      leftOutBecauseTheyDoNotNeedIt: withheld(item.type).map((f) => FIELDS[f]),
      theLetterAsks: ASK[item.type](item),
    };
  }

  checkRelease(id) {
    const item = this.item(id);
    if (!item) return refuse("That organisation is not on the list.", "id");
    if (this.data.ledger.some((e) => e.itemId === id)) return refuse(`The letter to ${item.label} has already been released.`);
    const missing = [];
    if (!this.data.people.personName) missing.push("the name of the person who died");
    if (item.type !== "aadhaar" && !this.data.people.yourName) missing.push("your name");
    if (missing.length) return refuse(`The letter still needs ${missing.join(" and ")}. Type it in "For the letters" on the page, not in the chat.`);
    if (item.type === "mobile" && this.plan().find((s) => s.id === id).state === "waiting") return refuse(`Not yet. ${this.whatIf(id).consequences.join(" ")}`);
    return { ok: true, to: item.label, learns: learns(item.type).map((f) => FIELDS[f]), withheld: withheld(item.type).map((f) => FIELDS[f]) };
  }

  release(id) {
    const check = this.checkRelease(id);
    if (!check.ok) return check;
    const item = this.item(id);
    this.data.ledger.push({ itemId: id, to: item.label, on: this.today(), learns: check.learns, text: this.letter(id) });
    this.changed();
    return { ok: true, to: item.label, inTheLetter: check.learns, leftOutOfLetter: check.withheld, next: "The letter is ready on the page to print or copy. Afterword does not send it." };
  }

  // What agents may see of an organisation. Never the account number.
  publicItem(item) {
    return { id: item.id, type: item.type, label: item.label, nominee: item.nominee, amount: item.amount, cooperative: item.cooperative, numberGiven: Boolean(item.ref) };
  }

  /** What an agent is told about doing a step now, or having done it already. */
  checkForAgents(stepId) {
    const { recover, ...check } = this.whatIf(stepId);
    return recover ? { ...check, ifNotDoneYet: "It is safer to wait.", ifAlreadyDone: `This can cause a problem while claims are open. ${recover}` } : check;
  }

  /** The case as agents see it: no names, phone numbers or account numbers. */
  forAgents() {
    return {
      today: this.today(),
      dateOfDeath: this.data.diedOn ? longDate(this.data.diedOn) : "Not given yet. Registering is free within 21 days of the death, so ask the visitor for the exact date.",
      filledInOnPage: Object.fromEntries(PRIVATE.map((k) => [FIELDS[k], Boolean(this.data.people[k])])),
      organisations: this.data.items.map((i) => this.publicItem(i)),
      lettersReleased: this.data.ledger.map(({ itemId, to, on }) => ({ id: itemId, to, on })),
      samplePartners: PARTNERS,
      condolenceInHindi: "यह सुनकर बहुत दुख हुआ। इस कठिन समय में हम आपके साथ हैं।",
      privacy: "Names, phone numbers and account numbers are held on the page and are never shown to you.",
    };
  }

  planForAgents() {
    return this.plan().map((s) => ({
      stepId: s.id,
      title: s.title,
      state: s.state,
      waitingFor: s.waitingFor,
      papers: s.papers,
      note: s.note,
      why: s.why || undefined,
      timing: s.timing,
      due: s.due ? longDate(s.due) : undefined,
      ...(s.clock ? this.clockForAgents(this.item(s.id)) : {}),
      daysLeft: s.daysLeft ?? undefined,
      basis: s.kind === "advice" ? "Afterword's advice, not a legal rule" : "Published procedure",
      source: s.source ? SOURCES[s.source].url : undefined,
    }));
  }

  disclosures() {
    return this.data.items.map((i) => ({ id: i.id, to: i.label, inTheLetter: learns(i.type).map((f) => FIELDS[f]), leftOutOfLetter: withheld(i.type).map((f) => FIELDS[f]) }));
  }

  loadExample() {
    this.reset();
    const died = new Date(this.now().getTime() - 6 * 86400000);
    this.setDate([died.getFullYear(), String(died.getMonth() + 1).padStart(2, "0"), String(died.getDate()).padStart(2, "0")].join("-"));
    this.setPeople({ personName: "Raghav Example", yourName: "Meera Example", relation: "Daughter", yourPhone: "00000 00000" });
    this.add({ type: "bank", label: "Sahyadri Bank", nominee: "no", amount: "5_to_15_lakh", ref: "0142" });
    this.add({ type: "insurance", label: "Deepam Life", nominee: "yes", ref: "SAMPLE-88" });
    this.add({ type: "epf", ref: "SAMPLE-UAN" });
    this.add({ type: "aadhaar", ref: "0000" });
    this.add({ type: "mobile", label: "Nila Mobile", ref: "00000 11111" });
    return { ok: true };
  }
}
