// The two tools at the heart of the page: finding money in a statement, and checking a bank's demand.
// All text goes in with textContent. The statement stays in this tab.
import { checkBank, replyToBank, RULE_LINKS } from "./bank-says.js";
import { explain, rupees } from "./found.js";
import { longDate } from "./plan.js";
import { SOURCES, TYPES } from "./rules.js";
import { findMoney } from "../statement/find-money.js";
import { openStatement, preparePdf, readText, StatementError } from "../statement/open-file.js";
import { aboutAccount } from "../statement/read-statement.js";

const $ = (s) => document.querySelector(s);
function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k !== null && k !== undefined && k !== ""));
  return node;
}
const shortDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit", timeZone: "UTC" });
const money = (n) => (n ? n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
const source = (key, words = "Source") => (key ? el("p", { className: "small" }, `${words}: `, el("a", { href: SOURCES[key].url, target: "_blank", rel: "noopener", textContent: SOURCES[key].label })) : "");
const SAMPLE_DIED = "2026-12-20";

export class MoneyView {
  constructor(app) {
    this.app = app;
    this.left = new Set();
    this.wireStatement();
    this.wireBank();
    // Fetch the PDF reader once the page is quiet, so a statement can be read offline.
    const soon = window.requestIdleCallback ?? ((f) => setTimeout(f, 1500));
    if (!navigator.connection?.saveData) soon(() => { preparePdf().catch(() => {}); this.bankCodes(); });
  }

  wireStatement() {
    const drop = $("#drop");
    $("#try-sample").addEventListener("click", () => this.sample());
    $("#file").addEventListener("change", (e) => { const file = e.target.files[0]; e.target.value = ""; if (file) this.open(file); });
    for (const kind of ["dragenter", "dragover"]) document.addEventListener(kind, (e) => { if ([...(e.dataTransfer?.types ?? [])].includes("Files")) { e.preventDefault(); drop.classList.add("over"); } });
    document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) drop.classList.remove("over"); });
    document.addEventListener("drop", (e) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); drop.classList.remove("over"); this.open(e.dataTransfer.files[0]); });
    $("#paste-go").addEventListener("click", () => {
      const read = readText($("#paste-text").value);
      if (read?.rows.length) this.show(read, "these lines"); else this.say("I could not find a line with a date and an amount in that. Copy the whole line, date included.");
    });
    $("#found-died").addEventListener("change", (e) => { const r = this.app.file.setDate(e.target.value); if (r.ok) this.look(); else $("#finds-msg").textContent = r.reason; });
    $("#finds-add").addEventListener("click", () => this.addAll());
  }

  say(text) { $("#drop-msg").textContent = text; }

  bankCodes() {
    this.codes ??= fetch(new URL("../statement/bank-codes.json", import.meta.url)).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    return this.codes;
  }

  async sample() {
    this.say("Opening the sample…");
    try {
      const response = await fetch(new URL("../sample-statement.pdf", import.meta.url));
      if (!response.ok) throw new Error(response.status);
      const file = new File([await response.blob()], "sample-statement.pdf");
      this.app.file.reset();
      this.app.file.setPeople({ personName: "Raghav Example", yourName: "Meera Example", relation: "Daughter", yourPhone: "00000 00000" });
      this.app.file.setDate(SAMPLE_DIED);
      this.app.fillPeople();
      $("#example-note").hidden = false;
      this.isSample = true;
      await this.open(file, true);
    } catch (error) { console.warn(error); this.say("The sample could not load. Please try again."); }
  }

  async open(file, sample = false) {
    if (!sample && this.isSample) { this.app.file.reset(); this.app.fillPeople(); $("#example-note").hidden = true; }
    this.isSample = sample;
    this.say("Reading it on this device…");
    try {
      const read = await openStatement(file, (wrong) => this.password(wrong));
      await this.show(read, sample ? "the sample statement" : "this statement");
    } catch (error) {
      if (!(error instanceof StatementError)) console.error(error);
      this.say(error instanceof StatementError ? error.message : "This file could not be read. Try the PDF or CSV from net banking, or paste the lines.");
    } finally { $("#unlock").hidden = true; $("#unlock-word").value = ""; }
  }

  password(wrong) {
    $("#unlock").hidden = false;
    $("#unlock-label").textContent = wrong ? "That password did not open it. Try again. Banks often use the date of birth, or part of the name with it." : "This file has a password. Type it to open the file on this device.";
    this.say("");
    $("#unlock-word").value = "";
    $("#unlock-word").focus();
    return new Promise((resolve) => {
      $("#unlock").onsubmit = (e) => { e.preventDefault(); resolve($("#unlock-word").value); };
      $("#unlock-no").onclick = () => resolve(null);
    });
  }

  async show(read, name) {
    this.rows = read.rows;
    this.read = read;
    this.name = name;
    this.about = aboutAccount(read.top);
    this.table = this.isSample ? { MALB: "Malhar Bank" } : await Promise.race([this.bankCodes(), new Promise((r) => setTimeout(() => r({}), 1500))]);
    this.left.clear();
    this.fresh = true;
    this.say("");
    this.look();
    $("#found").hidden = false;
    // Open the passbook at the first find.
    const first = $('#book [data-find="1"]');
    if (first) $(".book-scroll").scrollTop = first.offsetTop - 110;
    $("#found").classList.remove("fresh"); void $("#found").offsetWidth; $("#found").classList.add("fresh");
    $("#found").scrollIntoView();
    $("#found-h").focus({ preventScroll: true });
  }

  close() {
    this.rows = this.about = this.result = null;
    this.isSample = false;
    $("#found").hidden = true;
    $("#paste-text").value = "";
    this.say("");
  }

  look() {
    if (!this.rows) return;
    this.result = findMoney(this.rows, { about: this.about, codes: this.table, diedOn: this.app.file.data.diedOn, today: this.app.file.today() });
    // Accident cover goes into the plan only if the family says it was an accident.
    if (this.fresh) for (const f of this.result.finds) if (explain(f).optional) this.left.add(f.id);
    this.fresh = false;
    this.drawTop();
    this.drawBook();
    this.drawFinds();
    this.drawAfter();
  }

  drawTop() {
    const { finds, sure, from, to } = this.result;
    const more = finds.length - (sure ? 1 : 0);
    $("#found-h").textContent = !finds.length ? "Nothing hidden in this one." : sure ? `Signs of ${rupees(sure)} in life cover${more ? `, and ${more} more ${more === 1 ? "thing" : "things"} to ask about` : ""}.` : `${finds.length} ${finds.length === 1 ? "thing" : "things"} to ask about.`;
    const { checked, agree } = this.read;
    const proof = checked < 3 ? "" : agree === checked ? " Every balance adds up, so no line was missed or misread." : ` ${agree} of ${checked} balances add up, so check the lines against your copy.`;
    $("#found-sum").textContent = `Read ${this.rows.length} ${this.rows.length === 1 ? "line" : "lines"} in ${this.name}, from ${longDate(from)} to ${longDate(to)}.${proof}${finds.some((f) => f.needsDate) ? " Add the date of death to see whether the life cover was in force." : ""}${finds.length ? "" : " Try a longer period: the government covers are charged once a year, in late May or June."}`;
    $("#found-died").value = this.app.file.data.diedOn;
    $("#found-died").max = this.app.file.today();
    $("#finds-add").hidden = !finds.length;
  }

  /** The found lines with a line or two around each, as in the family's own passbook. */
  drawBook() {
    const { finds } = this.result;
    const mark = new Map();
    // Show the newest line for each find, and a few for finds with several payers.
    finds.forEach((f, n) => { for (const r of f.rows.slice(f.kind === "shares" ? -3 : -1)) mark.set(r.index, n + 1); });
    const keep = new Set();
    for (const i of mark.keys()) for (const j of [i - 1, i, i + 1]) if (this.rows[j]) keep.add(j);
    const shown = [...keep].sort((a, b) => a - b);
    $("#book-cap").textContent = `The lines that matter, from ${this.name}`;
    const head = el("thead", {}, el("tr", {}, ...["No.", "Date", "Details", "Amount"].map((t) => { const th = el("th", { textContent: t }); th.scope = "col"; return th; })));
    const body = el("tbody");
    let before = -1, order = 0;
    for (const i of shown) {
      if (i - before > 1) body.append(this.gap(i - before - 1));
      const r = this.rows[i], n = mark.get(i);
      const words = el("span", { textContent: r.text });
      const tr = el("tr", { className: n ? "hit" : "" }, el("td", { className: "n", textContent: n ?? "" }), el("td", { textContent: shortDate(r.date) }), el("td", { className: "words" }, words), el("td", { className: "sum", textContent: r.credit ? `+${money(r.credit)}` : money(r.debit) }));
      if (n) { tr.dataset.find = n; tr.style.setProperty("--turn", order++); }
      body.append(tr);
      before = i;
    }
    if (this.rows.length - 1 - before > 0) body.append(this.gap(this.rows.length - 1 - before));
    $("#book").replaceChildren(head, body);
  }

  gap(n) {
    const td = el("td", { textContent: `${n} other ${n === 1 ? "line" : "lines"}` });
    td.colSpan = 4;
    return el("tr", { className: "gap" }, td);
  }

  drawFinds() {
    $("#finds").replaceChildren(...this.result.finds.map((f, n) => {
      const t = explain(f);
      const li = el("li", { className: f.state });
      li.dataset.find = n + 1;
      li.append(el("h3", { textContent: t.title }));
      if (t.worth) li.append(el("p", { className: "worth", textContent: t.worth }));
      li.append(el("p", { textContent: t.why }), el("p", { className: "next" }, el("strong", { textContent: "Next: " }), t.next));
      if (t.caution) li.append(el("p", { className: "small", textContent: t.caution }));
      li.append(source(t.source));
      if (t.add.length) {
        const box = el("input", { type: "checkbox", checked: !this.left.has(f.id) });
        box.addEventListener("change", () => { box.checked ? this.left.delete(f.id) : this.left.add(f.id); });
        li.append(el("label", { className: "check" }, box, t.optional ? "It was an accident: put it in my plan" : "Put it in my plan"));
      }
      const show = (on) => () => { for (const row of document.querySelectorAll(`#book [data-find="${n + 1}"]`)) row.classList.toggle("look", on); };
      li.addEventListener("pointerenter", show(true));
      li.addEventListener("pointerleave", show(false));
      return li;
    }));
    $("#finds-msg").textContent = "";
  }

  drawAfter() {
    const { afterDeath } = this.result;
    const box = $("#after-death");
    box.hidden = !afterDeath.length;
    if (!afterDeath.length) return;
    const total = afterDeath.reduce((sum, r) => sum + r.debit, 0);
    box.replaceChildren(el("h3", { textContent: `${rupees(total)} left the account after the death` }), el("ul", {}, ...afterDeath.slice(0, 6).map((r) => el("li", { textContent: `${longDate(r.date)}: ${r.text}, ${rupees(r.debit)}` }))), el("p", { textContent: "If the family did not do this, ask the bank to stop the card and every automatic payment today." }));
  }

  /** Put the chosen finds, and the bank itself, into the plan. */
  addAll() {
    const file = this.app.file;
    const bank = this.isSample ? "Sahyadri Bank" : this.table?.[this.about.ifsc.slice(0, 4)] ?? "";
    const wanted = [{ type: "bank", label: bank, nominee: this.about.nominee || "unsure" }];
    for (const f of this.result.finds) if (!this.left.has(f.id)) wanted.push(...explain(f).add);
    const refused = [];
    let added = 0;
    for (const item of wanted) {
      const label = item.type === "locker" && bank ? bank : item.label || TYPES[item.type].name;
      if (file.data.items.some((i) => i.type === item.type && i.label === label)) continue;
      const result = file.add({ ...item, label });
      if (result.ok) added += 1; else if (!/already on the list/.test(result.reason)) refused.push(result.reason);
    }
    $("#finds-msg").textContent = refused[0] ?? (added ? `Done. ${added} added to the plan.` : "These are already in the plan.");
    if (added) { $("#order").scrollIntoView(); $("#order-h").focus({ preventScroll: true }); }
  }

  /** What the assistant may know: what was found and with which company, never a line, amount, date or name of a person. */
  forAgents() {
    if (!this.result) return { ok: false, reason: "No statement has been opened on the page. The visitor can choose one, or try the sample, at the top of the page. Never ask for a statement in the chat." };
    return {
      ok: true,
      count: this.result.finds.length,
      howToAnswer: `Name all ${this.result.finds.length}, each in one short line, so the family misses none. If you must leave any out, say how many.`,
      finds: this.result.finds.map((f) => { const t = explain(f); return { id: f.id, what: t.title, worth: t.worth || undefined, stillPaying: f.state === "strong", next: t.next, source: t.source ? SOURCES[t.source].url : undefined }; }),
      moneyLeftAfterTheDeath: this.result.afterDeath.length > 0,
      note: "Signs, not promises. The statement's lines, dates and amounts stay on the page and are not shown to you.",
    };
  }

  wireBank() {
    const form = $("#bank-form");
    form.addEventListener("submit", (e) => { e.preventDefault(); this.checkBank(); });
    $("#bank-example").addEventListener("click", () => {
      $("#bank-text").value = "Please bring a succession certificate from the court and two guarantors. Submit it only at the home branch. The process takes 45 working days.";
      form.elements.nominee.value = "yes";
      this.checkBank();
    });
  }

  checkBank() {
    const form = $("#bank-form"), f = form.elements;
    const { points, outside } = checkBank($("#bank-text").value, { nominee: f.nominee.value, amount: f.amount.value, cooperative: f.cooperative.checked, will: f.will.checked, dispute: f.dispute.checked });
    const words = { no: "Not allowed", yes: "Allowed", depends: "Depends" };
    $("#bank-points").replaceChildren(...points.map((p) => {
      const link = p.source ? RULE_LINKS[p.source] : RULE_LINKS.rbi;
      return el("li", { className: p.verdict }, el("p", { className: "verdict", textContent: words[p.verdict] }), el("h3", { textContent: p.name }), el("p", { textContent: p.says }), el("p", { className: "small" }, p.para ? `RBI directions, paragraph ${p.para}. ` : "", el("a", { href: link.url, target: "_blank", rel: "noopener", textContent: "Read the rule" })));
    }));
    const msg = $("#bank-msg");
    msg.replaceChildren();
    if (outside && !points.length) { msg.textContent = "PPF, Sukanya Samriddhi, senior citizens' savings and similar schemes have their own rules. The RBI directions this page checks leave them out (paragraph 6b)."; return; }
    if (outside) msg.append(el("p", { textContent: "This covers only the bank accounts, deposits and lockers you mentioned. PPF, Sukanya Samriddhi, senior citizens' savings and similar schemes have their own rules (paragraph 6b)." }));
    if (!points.length) { msg.textContent = "I found nothing in that which the RBI rules speak about. Type what the bank asked for, such as a certificate, a guarantor, a waiting time or a branch."; return; }
    const text = replyToBank(points, longDate(this.app.file.today()));
    if (text) {
      const button = el("button", { type: "button", textContent: "See the reply to the bank" });
      button.addEventListener("click", () => this.app.showText("Reply to the bank", text, "Print or copy it, and keep the bank's stamped copy. Afterword does not send it."));
      msg.append(button, el("span", { className: "small" }, "No answer in 30 days, or a bad one? Complain to the ", el("a", { href: "https://cms.rbi.org.in", target: "_blank", rel: "noopener", textContent: "RBI Ombudsman" }), " within the next 90 days."));
    }
  }
}
