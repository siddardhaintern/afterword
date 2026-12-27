// Draws the page from the case. All text goes in with textContent, never as HTML.
import { CaseFile } from "./case-file.js";
import { longDate } from "./plan.js";
import { SOURCES, TYPES } from "./rules.js";
import { FIELDS, learns } from "./disclosure.js";

const $ = (s) => document.querySelector(s);

function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k !== null && k !== undefined));
  return node;
}

export class App {
  static page = null;

  constructor() {
    this.asked = new Set();
    this.file = new CaseFile({ onChange: () => this.ready && this.draw() });
    this.ready = true;
    this.wire();
    this.draw();
  }

  wire() {
    $("#start").addEventListener("click", () => { $("#tell").scrollIntoView(); $("#people [name=personName]").focus({ preventScroll: true }); });
    $("#example").addEventListener("click", () => { this.asked.clear(); this.file.loadExample(); $("#example-note").hidden = false; this.fillPeople(); $("#order").scrollIntoView(); });
    $("#clear").addEventListener("click", () => { this.asked.clear(); this.file.reset(); $("#example-note").hidden = true; this.fillPeople(); $("#people [name=personName]").focus(); });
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
    $("#steps").replaceChildren(...steps.map((s) => this.drawStep(s, steps)));
  }

  drawStep(s, steps) {
    const names = s.waitingFor.map((id) => steps.find((x) => x.id === id).title);
    let state = { done: "Done", ready: "You can do this now", waiting: names.length > 2 ? `Waits for ${names.length} steps above` : `Waits for: ${names.join("; ")}` }[s.state];
    if (s.daysLeft !== null) state += s.daysLeft >= 0 ? `. Due by ${longDate(s.due)}, ${s.daysLeft} ${s.daysLeft === 1 ? "day" : "days"} left` : `. The free period ended on ${longDate(s.due)}; you can still register, with a fee`;
    const li = el("li", { className: s.state }, el("h3", { textContent: s.title }), el("p", { className: "state", textContent: state }));
    if (s.state !== "done") {
      if (s.why) li.append(el("p", { className: "why", textContent: s.why }));
      if (s.papers.length) li.append(el("p", { textContent: "Take with you:" }), el("ul", {}, ...s.papers.map((p) => el("li", { textContent: p }))));
      li.append(el("p", { textContent: s.note }));
      if (s.timing) li.append(el("p", { textContent: s.timing }));
      if (s.source) li.append(el("p", { className: "small" }, "Source: ", el("a", { href: SOURCES[s.source].url, target: "_blank", rel: "noopener", textContent: SOURCES[s.source].label })));
      if (s.kind === "advice" && s.type) li.append(el("p", { className: "small", textContent: "The timing is our advice, not a legal rule." }));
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

  showLetter(id) {
    const item = this.file.item(id);
    if (!item) return { ok: false, reason: "That organisation is not on the list." };
    const released = this.file.data.ledger.find((e) => e.itemId === id);
    this.openLetter = id;
    $("#letter-h").textContent = released ? `Released letter to ${item.label}` : `Draft letter to ${item.label}`;
    $("#letter-text").textContent = released ? released.text : this.file.letter(id);
    $("#letter-note").textContent = released ? "Print or copy this and deliver it yourself. Afterword does not send it." : "Releasing locks the wording and records who was told what. Afterword does not send it.";
    $("#letter-release").hidden = Boolean(released);
    $("#letter-copy").hidden = $("#letter-print").hidden = !released;
    if (!$("#letter").open) $("#letter").showModal();
    return { ok: true, to: item.label };
  }
}

App.page = new App();
