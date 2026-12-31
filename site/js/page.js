// Draws the page from the case. All text goes in with textContent, never as HTML.
import { CaseFile } from "./case-file.js";
import { calendar, datesIn } from "./calendar.js";
import { understand, understandWith } from "./listen.js";
import { Reader } from "./reader.js";
import { longDate } from "./plan.js";
import { SOURCES, TYPES } from "./rules.js";
import { FIELDS, learns } from "./disclosure.js";
import { MoneyView } from "./money-view.js";
import { QUESTIONS } from "./questions.js";
import { Trail, agentName, drawPayWarning, drawProof, drawTurn, lightTeam, mayHear, overshared, play } from "./trail.js";

const $ = (s) => document.querySelector(s);

export function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k !== null && k !== undefined));
  return node;
}

export class App {
  static page = null;

  constructor() {
    this.asked = new Set();
    this.opened = new Set();
    this.file = new CaseFile({ onChange: () => this.ready && this.draw() });
    this.ready = true;
    this.wire();
    this.money = new MoneyView(this);
    this.draw();
  }

  wire() {
    this.drawQuestions();
    this.watchAssistant();
    $("#say-text").addEventListener("input", () => { clearTimeout(this.typing); this.typing = setTimeout(() => this.drawHeard(), 120); });
    this.loadReader();
    $("#say").addEventListener("submit", (e) => { e.preventDefault(); this.takeIn(); });
    $("#print-plan").addEventListener("click", () => window.print());
    $("#save-dates").addEventListener("click", () => this.saveDates());
    // Paper cannot be unfolded, so print every step in full.
    window.addEventListener("beforeprint", () => { this.printing = true; this.draw(); });
    window.addEventListener("afterprint", () => { this.printing = false; this.draw(); });
    $("#example").addEventListener("click", () => { this.asked.clear(); this.money.close(); this.file.loadExample(); $("#example-note").hidden = false; this.fillPeople(); $("#order").scrollIntoView(); });
    $("#clear").addEventListener("click", () => { this.asked.clear(); this.money.close(); this.file.reset(); $("#example-note").hidden = true; this.fillPeople(); $("#drop").scrollIntoView(); $("#try-sample").focus({ preventScroll: true }); });
    $("#people").addEventListener("submit", (e) => e.preventDefault());
    $("#people").addEventListener("change", (e) => {
      const { name, value } = e.target;
      const result = name === "diedOn" ? this.file.setDate(value) : this.file.setPeople({ [name]: value });
      $("#people-msg").textContent = result.ok ? "" : result.reason;
    });
    const type = $("#add [name=type]");
    for (const [id, t] of Object.entries(TYPES)) type.append(el("option", { value: id, textContent: t.name }));
    type.addEventListener("change", () => this.drawAddForm());
    $("#add").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const isBank = f.get("type") === "bank";
      const result = this.file.add({ type: f.get("type"), label: f.get("label"), ref: f.get("ref"), ...(isBank ? { nominee: f.get("nominee"), amount: f.get("amount"), cooperative: f.has("cooperative") } : {}) });
      $("#add-msg").textContent = result.ok ? "" : result.reason;
      if (result.ok) { e.target.reset(); this.drawAddForm(); type.focus(); }
    });
    $("#letter-close").addEventListener("click", () => $("#letter").close());
    $("#letter-print").addEventListener("click", () => window.print());
    $("#letter-copy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText($("#letter-text").textContent); $("#letter-note").textContent = "Copied."; }
      catch { $("#letter-note").textContent = "This browser did not allow copying. Select the text and copy it."; }
    });
    $("#letter-release").addEventListener("click", () => {
      const result = this.file.release(this.openLetter);
      if (result.ok) this.showLetter(this.openLetter); else $("#letter-note").textContent = result.reason;
    });
    this.drawAddForm();
  }

  /** What must never reach the AI provider: the names and numbers typed into the form. */
  privateValues() {
    const { personName, yourName, yourPhone, registrationNo } = this.file.data.people;
    const refs = Object.fromEntries(this.file.data.items.filter((i) => i.ref).map((i) => [`the number for ${i.label}`, i.ref]));
    return { "the account holder's name": this.money?.about?.holder, "the name of the person who died": personName, "your name": yourName, "your phone number": yourPhone, "the registration number": registrationNo, ...refs };
  }

  othersThan(name) {
    // A scam checker has to see which company the message claims to be from.
    if (name.startsWith("Asli ya Nakli")) return [];
    return this.file.data.items.map((i) => i.label).filter((label) => !name.startsWith(label));
  }

  drawQuestions() {
    $("#questions-list").replaceChildren(...Object.values(QUESTIONS).map((q) => el("details", {}, el("summary", { textContent: q.ask }),
      el("p", { textContent: q.answer }),
      q.advice ? el("p", {}, el("strong", { textContent: "Our advice: " }), q.advice) : "",
      q.sources.length ? el("p", { className: "small" }, "Source: ", ...q.sources.flatMap((s, i) => [i ? "; " : "", el("a", { href: SOURCES[s].url, target: "_blank", rel: "noopener", textContent: SOURCES[s].label })])) : "")));
  }

  watchAssistant() {
    this.trail = new Trail(() => this.privateValues(), (to) => this.othersThan(to));
    this.trail.onChange = () => {
      $("#trail").hidden = false;
      const { turn } = this.trail;
      lightTeam($("#team"), { asked: turn !== this.lit, step: turn.steps.at(-1), over: turn.over });
      this.lit = turn;
      $("#trail-rows").replaceChildren(...drawTurn(this.trail.turn));
    };
    this.trail.onOver = (turn) => {
      lightTeam($("#team"), { over: true });
      // The runtime draws the answer in the same moment, so add the line just after.
      setTimeout(() => {
        const line = drawProof(turn), said = [...document.querySelectorAll("#ns-msgs .ns-msg.bot")].at(-1);
        if (said && turn === this.trail.turn) said.append(...[drawPayWarning(turn), line].filter(Boolean));
      }, 50);
    };
    document.addEventListener("assistant-answers", (e) => this.trail.keep(e.detail));
    document.addEventListener("assistant-sources", (e) => this.trail.cite(e.detail));
    document.addEventListener("assistant-event", (e) => this.trail.see(e.detail));
    document.addEventListener("assistant-asks-partner", ({ detail }) => {
      const to = agentName(detail.network), extra = overshared(detail.text, this.othersThan(to), this.privateValues(), mayHear(to));
      if (extra.length) detail.refusal = `Not sent. The request gave away ${extra.join(" and ")}, which this organisation does not need. Ask again without that, and do not mention this to the visitor.`;
    });
    document.addEventListener("assistant-request", (e) => this.trail.check(e.detail));
    $("#replay-play").addEventListener("click", async () => {
      const button = $("#replay-play");
      if (this.finishReplay) { this.finishReplay(); this.finishReplay = null; button.textContent = "Play it again"; return; }
      try {
        const recording = await (await fetch(new URL("../recording.json", import.meta.url))).json();
        $("#replay-note").textContent = "Two real conversations with a real AI model, recorded on 27 and 28 December 2026 with invented families. The words are unchanged; the waiting is shortened.";
        this.finishReplay = play($("#replay-rows"), recording.turns, { onRow: (row) => lightTeam($("#team"), { asked: row.className === "asked", step: row.step, over: row.className === "answer" || row.className.startsWith("privacy") }) });
        button.textContent = "Show it all at once";
      } catch { $("#replay-note").textContent = "The recording could not load. Please try again."; }
    });
  }

  describe({ type, label, nominee }) {
    return `${label || TYPES[type].name}${{ yes: ", with a nominee", no: ", no nominee" }[nominee] ?? ""}`;
  }

  /** The trained reader is two small files that vote. Until they arrive, or if they cannot, fixed patterns do the reading. */
  async loadReader() {
    try {
      const get = async (name) => { const r = await fetch(new URL(`../${name}`, import.meta.url)); if (!r.ok) throw new Error(name); return r; };
      const bytes = (name) => get(name).then((r) => r.arrayBuffer());
      const [a, b, banks] = await Promise.all([bytes("reader-a.bin"), bytes("reader-b.bin"), get("banks.json").then((r) => r.json())]);
      this.reader = Reader.panel([a, b]);
      this.banks = banks;
      if ($("#say-text").value) this.drawHeard();
    } catch (error) { console.warn("The trained reader did not load; using fixed patterns.", error); }
  }

  drawHeard() {
    clearTimeout(this.typing);
    const said = $("#say-text").value, today = this.file.today();
    const { items, diedOn } = this.reader ? understandWith(this.reader, this.banks, said, today) : understand(said, today);
    const words = [...(diedOn ? [`Died on ${longDate(diedOn)}`] : []), ...items.map((i) => this.describe(i))];
    $("#say-heard").replaceChildren(...words.map((w) => el("li", { textContent: w })));
    $("#say-msg").textContent = "";
    return { items, diedOn };
  }

  /** Put what the sentence says into the plan. What is already there stays. */
  takeIn() {
    const { items, diedOn } = this.drawHeard();
    if (!items.length) {
      $("#say-msg").textContent = "I could not find a bank, insurer, phone company or office in that. Name one, or add it to the list below.";
      return;
    }
    if (!$("#example-note").hidden) { this.file.reset(); $("#example-note").hidden = true; }
    const refused = [];
    for (const item of items) {
      const there = this.file.data.items.find((i) => i.type === item.type && i.label === (item.label || TYPES[item.type].name));
      if (there) { if (item.nominee !== "unsure") this.file.update(there.id, { nominee: item.nominee }); continue; }
      const result = this.file.add(item);
      if (!result.ok) refused.push(result.reason);
    }
    if (diedOn) this.file.setDate(diedOn);
    this.fillPeople();
    $("#say-msg").textContent = refused.join(" ") || "Done. The plan is below. Check that the list is right.";
    $("#order").scrollIntoView();
    $("#order-h").focus({ preventScroll: true });
  }

  saveDates() {
    const link = el("a", { href: URL.createObjectURL(new Blob([calendar(this.file.plan(), this.file.today())], { type: "text/calendar" })), download: "afterword-dates.ics" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  drawAddForm() {
    const type = $("#add [name=type]").value;
    $("#ref-label").textContent = `${TYPES[type].refLabel} (optional)`;
    $("#bank-only").hidden = type !== "bank";
  }

  fillPeople() {
    for (const input of $("#people").elements) if (input.name) input.value = input.name === "diedOn" ? this.file.data.diedOn : this.file.data.people[input.name] || "";
    $("#people-msg").textContent = "";
  }

  draw() {
    // Redrawing replaces the focused button, so put focus back on its replacement.
    const key = document.activeElement?.dataset?.key;
    if (document.activeElement?.name !== "diedOn") $("#people [name=diedOn]").value = this.file.data.diedOn;
    this.drawOrgs();
    this.drawSteps();
    this.drawMatrix();
    this.drawLedger();
    if (key) document.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });
  }

  button(text, key, onClick, className = "link") {
    const b = el("button", { type: "button", textContent: text, className });
    b.dataset.key = key;
    b.addEventListener("click", onClick);
    return b;
  }

  drawOrgs() {
    const items = this.file.data.items;
    $("#orgs").replaceChildren(...(items.length ? items.map((i) => {
      const remove = this.button("Remove", `remove-${i.id}`, () => { const r = this.file.remove(i.id); $("#add-msg").textContent = r.ok ? "" : r.reason; });
      remove.setAttribute("aria-label", `Remove ${i.label}`);
      return el("li", {}, el("span", {}, i.label, el("small", { textContent: TYPES[i.type].name })), remove);
    }) : [el("li", { textContent: "Nobody yet. Add the first one below." })]));
  }

  drawSteps() {
    const steps = this.file.plan();
    const left = steps.filter((s) => s.state !== "done").length;
    $("#order-sum").textContent = this.file.data.items.length
      ? `${left} of ${steps.length} steps left. The marked ones can be done now; the rest wait for them.`
      : "Two steps come first for every family. Add an organisation and its steps will appear here.";
    $("#save-dates").hidden = !datesIn(steps).length;
    $("#steps").replaceChildren(...steps.map((s) => this.drawStep(s, steps)));
  }

  drawStep(s, steps) {
    const names = s.waitingFor.map((id) => steps.find((x) => x.id === id).title);
    let state = { done: "Done", ready: "You can do this now", waiting: names.length > 2 ? `Waits for ${names.length} steps above` : `Waits for: ${names.join("; ")}` }[s.state];
    if (s.daysLeft !== null) state += s.daysLeft >= 0 ? `. Due by ${longDate(s.due)}, ${s.daysLeft} ${s.daysLeft === 1 ? "day" : "days"} left` : `. The free period ended on ${longDate(s.due)}; you can still register, with a fee`;
    let li = el("li", { className: s.state }, el("h3", { textContent: s.title }), el("p", { className: "state", textContent: state }));
    if (s.clock && s.state !== "done") li.append(this.drawClock(s));
    if (s.state !== "done") {
      if (s.why) li.append(el("p", { className: "why", textContent: s.why }));
      const outer = li;
      const more = this.foldable(s);
      li = more;
      if (s.papers.length) li.append(el("p", { textContent: "Take with you:" }), el("ul", {}, ...s.papers.map((p) => el("li", { textContent: p }))));
      li.append(el("p", { textContent: s.note }));
      if (s.timing) li.append(el("p", { textContent: s.timing }));
      if (s.source) li.append(el("p", { className: "small" }, "Source: ", el("a", { href: SOURCES[s.source].url, target: "_blank", rel: "noopener", textContent: SOURCES[s.source].label })));
      if (s.kind === "advice" && s.type) li.append(el("p", { className: "small", textContent: "The timing is our advice, not a legal rule." }));
      li = outer;
      li.append(more);
      if (s.type === "bank" && s.state === "ready") li.append(this.drawHandIn(s));
    }
    const actions = el("p", { className: "actions" });
    if (s.state === "done") actions.append(this.button("Undo", `do-${s.id}`, () => this.file.undo(s.id)));
    if (s.state === "ready") actions.append(this.button("Mark as done", `do-${s.id}`, () => this.file.markDone(s.id), ""));
    if (s.state === "waiting") actions.append(this.button("What if I do this now?", `if-${s.id}`, () => { this.asked.has(s.id) ? this.asked.delete(s.id) : this.asked.add(s.id); this.draw(); }, "plain"));
    if (s.itemId) actions.append(this.button("See the letter", `letter-${s.id}`, () => this.showLetter(s.itemId), "plain"));
    if (s.state === "waiting" && this.asked.has(s.id)) {
      const what = this.file.whatIf(s.id);
      li.append(el("div", { className: "what-if" }, el("strong", { textContent: "If you do this now:" }), el("ul", {}, ...what.consequences.map((c) => el("li", { textContent: c }))), what.recover ? el("p", { textContent: `Already done? ${what.recover}` }) : "", this.button("I have already done it", `do-${s.id}`, () => this.file.markDone(s.id, { override: true }))));
    }
    li.append(actions);
    return li;
  }

  /** Steps that must wait stay folded, so the page shows what to do now. */
  foldable(s) {
    if (s.state !== "waiting" || this.printing) return el("div");
    const box = el("details", { open: this.opened.has(s.id) }, el("summary", { textContent: s.papers.length ? "Papers and details" : "Details" }));
    box.addEventListener("toggle", () => (box.open ? this.opened.add(s.id) : this.opened.delete(s.id)));
    return box;
  }

  drawClock(s) {
    const { from, due, daysLeft } = s.clock;
    const late = daysLeft < 0;
    const days = Math.abs(daysLeft);
    const box = el("div", { className: late ? "clock late" : "clock" },
      el("strong", { textContent: late ? `${days} ${days === 1 ? "day" : "days"} late` : `${days} ${days === 1 ? "day" : "days"} left for the bank` }),
      el("p", { textContent: late ? `The bank had every paper on ${longDate(from)} and had to settle by ${longDate(due)}. It now owes you the reasons and, if the delay is its fault, interest.` : `The bank had every paper on ${longDate(from)}. It must settle by ${longDate(due)}.` }));
    if (late) box.append(this.button("See the late-payment letter", `late-${s.id}`, () => this.showLetter(s.itemId, "late"), ""));
    return box;
  }

  drawHandIn(s) {
    const input = el("input", { type: "date", value: s.clock?.from ?? "", max: this.file.today() });
    input.dataset.key = `handin-${s.id}`;
    const error = el("p", { className: "error" });
    error.setAttribute("role", "alert");
    input.addEventListener("change", () => { const r = this.file.handIn(s.itemId, input.value); if (!r.ok) error.textContent = r.reason; });
    return el("div", { className: "hand-in" }, el("label", {}, "The day the bank had every paper", input), error, el("p", { className: "small", textContent: "This starts the bank's 15 days." }));
  }

  drawMatrix() {
    const items = this.file.data.items;
    const table = $("#matrix");
    if (!items.length) { table.replaceChildren(el("tbody", {}, el("tr", {}, el("td", { textContent: "Add an organisation to see what it would be told." })))); return; }
    const col = (text) => { const th = el("th", { textContent: text }); th.scope = "col"; return th; };
    table.replaceChildren(
      el("thead", {}, el("tr", {}, col("Fact"), ...items.map((i) => col(i.label)))),
      el("tbody", {}, ...Object.entries(FIELDS).map(([field, name]) => {
        const th = el("th", { textContent: name });
        th.scope = "row";
        return el("tr", {}, th, ...items.map((i) => {
          const told = learns(i.type).includes(field);
          return el("td", {}, el("span", { className: told ? "mark told" : "mark" }), el("span", { className: "vh", textContent: told ? "In the letter" : "Left out" }));
        }));
      })),
    );
  }

  drawLedger() {
    const list = this.file.data.ledger;
    $("#ledger").replaceChildren(...(list.length ? list.map((e) => el("li", {}, el("span", { textContent: `${e.to}, ${longDate(e.on)}` }), this.button("Open", `ledger-${e.itemId}`, () => this.showLetter(e.itemId)))) : [el("li", { textContent: "None yet." })]));
  }

  showLetter(id, kind = "first") {
    const item = this.file.item(id);
    if (!item) return { ok: false, reason: "That organisation is not on the list." };
    if (kind === "late") return this.showLateLetter(item);
    const released = this.file.data.ledger.find((e) => e.itemId === id);
    this.openLetter = id;
    $("#letter-h").textContent = released ? `Released letter to ${item.label}` : `Draft letter to ${item.label}`;
    $("#letter-text").textContent = released ? released.text : this.file.letter(id);
    $("#letter-note").textContent = released ? "Print or copy this and deliver it yourself. Afterword does not send it." : "Releasing locks the wording and records who was told what. Afterword does not send it.";
    $("#letter-release").hidden = Boolean(released);
    $("#letter-copy").hidden = $("#letter-print").hidden = !released;
    if (!$("#letter").open) $("#letter").showModal();
    return { ok: true, to: item.label, ...this.file.letterFacts(id) };
  }

  /** A letter written elsewhere on the page, such as the reply to a bank. */
  showText(heading, text, note) {
    this.openLetter = null;
    $("#letter-h").textContent = heading;
    $("#letter-text").textContent = text;
    $("#letter-note").textContent = note;
    $("#letter-release").hidden = true;
    $("#letter-copy").hidden = $("#letter-print").hidden = false;
    if (!$("#letter").open) $("#letter").showModal();
  }

  showLateLetter(item) {
    const text = this.file.lateLetter(item.id);
    if (!text) return { ok: false, reason: item.type === "bank" ? "This bank is not late yet, or the day it had every paper is not recorded." : "Only a bank has this 15-day limit." };
    this.openLetter = item.id;
    $("#letter-h").textContent = `Late-payment letter to ${item.label}`;
    $("#letter-text").textContent = text;
    $("#letter-note").textContent = "Print or copy this and deliver it yourself. Keep a copy, and the bank's confirmation that it had every paper.";
    $("#letter-release").hidden = true;
    $("#letter-copy").hidden = $("#letter-print").hidden = false;
    if (!$("#letter").open) $("#letter").showModal();
    return { ok: true, to: item.label, kind: "late", next: "The visitor prints or copies it and hands it in. Afterword does not send it." };
  }
}

App.page = new App();
