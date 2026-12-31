// Shows the work behind an answer: which assistant asked which, in what words, what came
// back, and whether anything private went to the AI provider. The same view plays the
// recorded conversation, so what a visitor sees there is what a live one looks like.

import { SOURCES } from "./rules.js";

const AGENTS = {
  afterword_guide: "The guide",
  sequence_keeper: "The sequence keeper",
  letter_desk: "The letter desk",
  sahyadri_bank_desk: "Sahyadri Bank's own assistant",
  deepam_life_desk: "Deepam Life's own assistant",
  nila_mobile_desk: "Nila Mobile's own assistant",
  money_finder: "The money finder",
  asli_ya_nakli: "Asli ya Nakli's own assistant",
};
const DID = {
  website_get_case: "read your list",
  website_add_organisation: "added an organisation to your list",
  website_update_organisation: "updated an organisation on your list",
  website_set_date_of_death: "set the date of death",
  website_get_plan: "worked out the safe order",
  website_check_step: "checked what happens if you do it now",
  website_mark_step_done: "marked a step as done",
  website_record_papers_handed_in: "started the bank's 15 days",
  website_papers_for_organisation: "looked up the papers",
  website_get_statement_finds: "read what was found in the statement",
  website_check_bank_demand: "checked the bank's demand against RBI's rules",
  website_answer_common_question: "looked up a checked answer",
  website_explain_statement_line: "worked out what that line means",
  website_check_message: "checked the message against its rules",
  website_get_report_steps: "looked up how to report it",
  website_open_draft_letter: "opened a letter for you to read",
  website_who_learns_what: "checked what the letter may say",
  website_release_letter: "asked you to release a letter",
  website_get_bereavement_rules: "read its own published rules",
};
// Reading the list, or writing to it, teaches the assistant no rule.
const NO_FACTS = new Set(["website_get_case", "website_add_organisation", "website_update_organisation", "website_set_date_of_death"]);
const CLAIMS = /₹|\d+\s*(?:days?|din|दिन)|\b(?:must|cannot|can't|allowed|permitted|required|entitled|liable|law|legal|rules?|certificate|papers?|documents?|claim|banks?)\b|कानून|नियम|बैंक|दावा/i;

/** The published sources named anywhere in a look-up's result. */
export function sourcesIn(value, seen = new Map()) {
  if (typeof value === "string") {
    const known = Object.values(SOURCES).find((s) => s.url === value);
    if (known) seen.set(known.url, known);
  } else if (value && typeof value === "object") Object.values(value).forEach((v) => sourcesIn(v, seen));
  return [...seen.values()];
}

/** A look-up's result as plain {question, answer} pairs, for when the AI leaves something out or stops. */
export function readyAnswers(name, result) {
  if (!result?.ok) return [];
  if (name === "answer_common_question") return result.answers;
  if (name === "check_bank_demand") return result.points.map((p) => ({ question: `${p.about}: ${p.verdict}`, answer: p.rule }));
  if (name === "get_statement_finds") return result.finds.map((f) => ({ question: f.what, answer: f.next, find: true }));
  return [];
}

/** The words that show an answer mentioned a find: the names after its colon, its short name, or its last word. */
const keysOf = (title) => {
  const names = title.split(": ")[1];
  if (names && !/not named|paid in/.test(names)) return names.split(/, | and \d+ more/).filter(Boolean);
  return [title.match(/\(([A-Z]+)\)/)?.[1] ?? title.replace(/ \(.*$/, "").split(" ").at(-1)];
};

/** Finds from the statement that a list of them forgot. An answer about one or two finds is not a list. */
export function forgotten(answer, ready = []) {
  const finds = ready.filter((r) => r.find), said = answer.toLowerCase();
  const missing = finds.filter((f) => !keysOf(f.question).some((k) => said.includes(k.toLowerCase())));
  return finds.length - missing.length >= 3 && !/[\u0900-\u0DFF]/.test(answer) ? missing : [];
}

/** What stands behind a finished answer: its sources, or a warning that nothing was looked up. */
export function proofOf({ answer, checked, sources = [], ready = [] }) {
  // The AI stopped before it wrote an answer. If a checked one was already found, the family still gets it.
  if (!answer) return ready.length ? { text: "The AI did not finish, but here is what it had looked up.", ready, sources } : null;
  const missed = forgotten(answer, ready);
  if (missed.length) return { text: `Also found in the statement (${missed.length}):`, ready: missed, sources };
  if (sources.length) return { text: "Looked up in:", sources };
  if (checked === false && answer.length > 80 && CLAIMS.test(answer)) return { warn: true, text: "The assistant looked nothing up for this answer, so it may be wrong. Please check it before you act on it.", sources: [] };
  return null;
}

/** Reply text without the chat's formatting marks. The words stay as they were. */
export const readable = (text) => String(text)
  .replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1")
  .replace(/^[ \t]*\|[\s:|-]+\|[ \t]*$\n?/gm, "")
  .replace(/^[ \t]*\|(.+)\|[ \t]*$/gm, (_, row) => `• ${row.split("|").map((c) => c.trim()).filter(Boolean).join(". ")}`)
  .replace(/\s*#{1,6}\s+/g, "\n\n")
  .replace(/(^|\s)[*-]\s+(?=\S)/g, "\n• ")
  .replace(/\s+(\d\.)\s+(?=\*\*)/g, "\n$1 ")
  .replace(/\*\*|`/g, "")
  .trim();
const midway = (name) => name.replace(/^The /, "the ");
const words = (name) => name.replace(/^website_/, "").replaceAll("_", " ");
export const agentName = (id) => AGENTS[id] ?? AGENTS[Object.keys(AGENTS).find((k) => id?.endsWith(k))] ?? words(id ?? "an assistant");

/** The request in an assistant's arguments: its longest piece of text. */
function request(args) {
  if (typeof args === "string") { try { return request(JSON.parse(args)); } catch { return args; } }
  return Object.values(args ?? {}).filter((v) => typeof v === "string").sort((a, b) => b.length - a.length)[0] ?? "";
}

/** Folds the runtime's events into turns of {asked, steps, answer, requests, private}. */
export class Trail {
  constructor(privateValues = () => ({}), others = () => []) {
    this.privateValues = privateValues;
    this.others = others;
    this.turns = [];
    this.spans = new Map();
    this.onChange = () => {};
    this.onOver = () => {};
  }

  get turn() { return this.turns.at(-1); }

  see(ev) {
    if (ev.phase === "start" && ev.id) this.spans.set(ev.id, ev);
    if (ev.kind === "run") {
      if (ev.phase === "start") this.turns.push({ asked: ev.input || "", steps: [], answer: "", requests: 0, private: [], checked: false, sources: [], ready: [] });
      else if (this.turn) { this.turn.over = true; this.onOver(this.turn); }
    } else if (!this.turn) {
      return;
    } else if (ev.kind === "tool" && ev.phase === "start") {
      // Drawing buttons or a table for the chat is not a question to anyone.
      if (ev.tool === "render_cruse") return;
      const by = this.nearestAgent(ev.parent);
      if (ev.tool in DID || ev.toolKind === "website") this.look(by, ev.tool);
      else this.hand(ev, by);
    } else if (ev.kind === "tool" && ev.phase === "end" && ev.status === "error") {
      const step = this.turn.steps.find((s) => s.id === ev.id);
      if (!step || step.partner?.overshared.length) return;
      step.failed = true;
    } else if (ev.kind === "composition_limit") {
      const step = this.turn.steps.findLast((s) => s.id && s.id === this.toolAbove(ev.parent));
      if (step) step.failed = true;
    } else if (ev.kind === "agent_result") {
      const text = String(ev.text ?? "");
      const step = this.turn.steps.findLast((s) => s.id && s.id === this.toolAbove(ev.parent));
      if (step) { step.heard = text; if (step.partner) this.turn.checked = true; }
      else this.turn.answer = text;
    } else {
      return;
    }
    this.onChange();
  }

  hand(ev, by) {
    const to = agentName(ev.tool);
    const step = { id: ev.id, by, to, said: request(ev.args), did: [], heard: "" };
    if ((/_desk$/.test(ev.tool) && ev.tool !== "letter_desk") || /asli_ya_nakli$/.test(ev.tool)) step.partner = { overshared: overshared(step.said, this.others(to), this.privateValues(), mayHear(to)) };
    this.turn.steps.push(step);
  }

  /** Remember the sources that a look-up in this turn returned. */
  cite(sources) {
    if (!this.turn || this.turn.over) return;
    for (const s of sources) if (!this.turn.sources.some((x) => x.url === s.url)) this.turn.sources.push(s);
    this.onChange();
  }

  /** Keep the checked answers a look-up returned, in case the AI never finishes its own. */
  keep(answers) {
    if (!this.turn || this.turn.over) return;
    for (const a of answers) if (!this.turn.ready.some((r) => r.question === a.question)) this.turn.ready.push(a);
  }

  look(by, tool) {
    if (!NO_FACTS.has(tool)) this.turn.checked = true;
    const did = DID[tool] ?? words(tool);
    // What an assistant did after being asked belongs with that request.
    const asked = this.turn.steps.findLast((s) => s.to === by);
    if (asked) { if (!asked.did.includes(did)) asked.did.push(did); return; }
    const last = this.turn.steps.at(-1);
    if (last?.by === by && !last.to) { if (!last.did.includes(did)) last.did.push(did); } else this.turn.steps.push({ by, did: [did] });
  }

  /** Climb from a span to the nearest assistant. A partner site's assistants all count as that site. */
  nearestAgent(id) {
    let agent;
    for (let s = this.spans.get(id); s; s = this.spans.get(s.parent)) {
      if (s.kind === "remote_call") return agentName(s.network);
      if (s.kind === "agent") agent ??= agentName(s.agent);
    }
    return agent ?? "The guide";
  }

  toolAbove(id) {
    for (let s = this.spans.get(id); s; s = this.spans.get(s.parent)) if (s.kind === "tool") return s.id;
    return null;
  }

  /** Look through one request to the AI provider for the names and numbers in the form. */
  check(body) {
    if (!this.turn) return;
    this.turn.requests += 1;
    for (const label of found(body, this.privateValues())) if (!this.turn.private.includes(label)) this.turn.private.push(label);
    this.onChange();
  }
}

/** A scam report is about money, so a scam checker may hear an amount. Nobody else needs one. */
export const mayHear = (name) => ({ money: !name.startsWith("Asli ya Nakli") });

/** What a request to another organisation gives away beyond its own business. */
export function overshared(said, others = [], values = {}, { money = true } = {}) {
  return [
    ...(money && /₹|\brs\.?\s*\d|\brupees?\b|\blakhs?\b|\bcrores?\b|\d_lakh/i.test(said) ? ["how much money is involved"] : []),
    ...others.filter((o) => said.toLowerCase().includes(o.toLowerCase())).map((o) => `the name ${o}`),
    ...found(said, values),
  ];
}

const flat = (s) => String(s).toLowerCase().replace(/[\s\-–/().]+/g, "");
const alone = (word, text) => new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[^\p{L}\p{N}\p{M}]/gu, "\\$&")}(?![\\p{L}\\p{N}\\p{M}])`, "iu").test(text);

/**
 * Labels of the private values found in a request. A long value is matched whatever its
 * spaces and dashes. A short one, or a first name, must stand as a word of its own; first
 * names are not looked for in the site's fixed instructions, where "Will" is just a word.
 */
export function found(body, values) {
  let chat = body;
  try { chat = JSON.parse(body).messages.filter((m) => m.role !== "system").map((m) => `${typeof m.content === "string" ? m.content : JSON.stringify(m.content ?? "")} ${JSON.stringify(m.tool_calls ?? "")}`).join("\n"); } catch { /* Not a chat request: read it all. */ }
  const all = flat(body);
  return Object.entries(values).filter(([label, value]) => {
    const v = String(value ?? "").trim();
    if (!v) return false;
    if (flat(v).length > 6 ? all.includes(flat(v)) : alone(v, chat)) return true;
    const first = v.split(/\s+/)[0];
    return /name/i.test(label) && first.length > 2 && alone(first, chat);
  }).map(([label]) => label);
}

export function privacyLine({ requests, private: seen }, recorded = false) {
  if (!requests) return "";
  const sent = `${requests} ${requests === 1 ? "request" : "requests"} went to the AI provider.`;
  return seen.length
    ? `${sent} At least one held: ${seen.join(", ")}. The page does not send these, so they were probably typed into the chat.`
    : `${sent} ${recorded ? "The page checked each one" : "This page checked each one"}: none held a name, phone number, account number or registration number from the form.`;
}

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

function drawStep(step) {
  if (!step.to) return Object.assign(el("li", { className: "did" }, el("strong", { textContent: step.by }), ` ${step.did.join(", then ")}.`), { step });
  const li = el("li", { className: step.partner ? "handoff partner" : "handoff" },
    el("p", { className: "route" }, el("strong", { textContent: step.by }), " asked ", el("strong", { textContent: midway(step.to) })),
    el("blockquote", { textContent: step.said }));
  if (step.failed) li.append(el("p", { className: "kept bad", textContent: "This request was not answered." }));
  if (step.partner) {
    const extra = step.partner.overshared;
    li.append(el("p", { className: extra.length ? "kept bad" : "kept", textContent: extra.length ? `Stopped by this page, not sent. It gave away ${extra.join(" and ")}.` : step.to.startsWith("Asli ya Nakli") ? "This is another team's live site. It was told what the caller said, with nothing private from the form." : "It was not told how much money is involved, or which other organisations there are." }));
  }
  if (step.did.length) li.append(el("p", { className: "route", textContent: `It ${step.did.join(", then ")}.` }));
  if (step.heard) li.append(el("details", {}, el("summary", { textContent: "What came back" }), el("p", { textContent: readable(step.heard) })));
  li.step = step;
  return li;
}

const addLinks = (line, sources) => sources.forEach((s, i) => line.append(i ? "; " : " ", el("a", { href: s.url, target: "_blank", rel: "noopener", textContent: s.label })));

const PAY = /\b(?:pay|paid|send|transfer|deposit|bhej\w*|bharo|bharna|jama)\b|भेज|भुगतान|जमा/i;
const FEE = /\b(?:fees?|charges?|tax|gst|deposit|advance|token)\b|शुल्क|फीस/i;
const HURRY = /\b(?:releas\w*|approved|unlock|today|immediately|urgent\w*|within \d+ (?:hours?|minutes?)|upi|qr|cancel\w*|officer|agent|do not tell|don'?t tell|aaj|turant|abhi)\b|आज|तुरंत/i;
const BY_UPI_FIRST = /\b(?:pay|send|transfer)\b.{0,30}\bfirst\b.{0,15}\b(?:upi|qr)\b|\b(?:upi|qr)\b.{0,20}\bfirst\b/i;
const SECRET = /\b(?:share|send|tell|give|forward|enter|batao|bata|bhejo?|de do|dijiye)\b.{0,40}\b(?:otp|upi pin|atm pin|cvv|password)\b|\b(?:otp|upi pin|atm pin|cvv|password)\b.{0,30}\b(?:share|send|tell|give|batao|bata|bhejo?|maang\w*|asking|asked)\b|ओटीपी/i;

/**
 * Whether a message asks for money before money is paid out, or for a secret code. A partner's
 * scam checker can miss this, and so can an AI, so the page looks for itself.
 */
export const payFirst = (text) => (PAY.test(text) && FEE.test(text) && HURRY.test(text)) || BY_UPI_FIRST.test(text) || SECRET.test(text);

/** The page's own warning. It stays, whatever any assistant answered. */
export const drawPayWarning = (turn) => (payFirst(turn.asked) ? el("p", { className: "proof bad" }, "This page's own check: do not pay, and do not share a code. Being asked for a fee before a claim is paid, or for an OTP or PIN, is a common sign of fraud, even if a checker found nothing. Call the insurer or bank on the number on your passbook or policy. If money has already gone, call 1930, the national cybercrime helpline.") : null);

/** What the page itself adds under an answer in the chat. */
export function drawProof(turn) {
  const proof = proofOf(turn);
  if (!proof) return null;
  const line = el("p", { className: proof.warn ? "proof bad" : "proof" }, proof.text);
  if (proof.ready) {
    const box = el("div", { className: "proof" }, el("p", { textContent: proof.text }));
    for (const a of proof.ready) box.append(el("p", {}, el("strong", { textContent: a.question })), el("p", { textContent: a.answer }), ...(a.ourAdvice ? [el("p", {}, el("strong", { textContent: "Our advice: " }), a.ourAdvice)] : []));
    if (proof.sources.length) box.append(line);
    line.textContent = "Source:";
    addLinks(line, proof.sources);
    return box;
  }
  addLinks(line, proof.sources);
  return line;
}

/** The rows for one turn, in order, ready to be shown at once or one by one. */
export function drawTurn(turn, recorded = false) {
  const rows = [el("li", { className: "asked" }, el("p", { className: "route" }, el("strong", { textContent: recorded ? "The family asked" : "You asked" })), el("p", { textContent: turn.asked })), ...turn.steps.map(drawStep)];
  if (turn.answer) rows.push(el("li", { className: "answer" }, el("p", { className: "route" }, el("strong", { textContent: "The guide answered" })), el("p", { textContent: readable(turn.answer) })));
  const line = privacyLine(turn, recorded);
  if (line) rows.push(el("li", { className: turn.private.length ? "privacy bad" : "privacy", textContent: line }));
  return rows;
}

/** Light up who is at work now, and leave a mark on everyone who has helped with this question. */
export function lightTeam(team, { asked, step, over } = {}) {
  team.classList.add("live");
  const cards = [...team.querySelectorAll("[data-agent]")];
  const cardOf = (name) => cards.find((c) => c.dataset.agent === name) ?? cards.find((c) => c.dataset.agent === "desks" && /own assistant$/.test(name));
  if (asked) cards.forEach((c) => c.classList.remove("on", "helped"));
  const active = over ? null : cardOf(step ? step.to ?? step.by : "The guide");
  for (const c of cards) c.classList.toggle("on", c === active);
  active?.classList.add("helped");
  const stopped = step?.partner?.overshared.length;
  team.querySelector("#team-now").textContent = over ? "Answered. The marked ones helped."
    : !step ? "The guide is reading the question."
    : !step.to ? `${step.by} ${step.did.at(-1)}.`
    : stopped ? `This page stopped a request to ${midway(step.to)}. It said too much.`
    : `${step.by} asks ${midway(step.to)}.`;
}

/** Play recorded turns into a list, row by row. Returns a function that shows the rest at once. */
export function play(list, turns, { gap = 1100, onRow = () => {} } = {}) {
  const rows = turns.flatMap((t) => drawTurn(t, true));
  list.replaceChildren();
  let timer;
  const next = () => {
    if (!rows.length) return;
    const row = rows.shift();
    list.append(row);
    onRow(row);
    timer = setTimeout(next, gap);
  };
  const finish = () => { clearTimeout(timer); for (const row of rows.splice(0)) { list.append(row); onRow(row); } };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
  else next();
  return finish;
}
