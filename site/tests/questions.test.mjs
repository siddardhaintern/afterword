import test from "node:test";
import assert from "node:assert/strict";
import { QUESTIONS, questionAction } from "../js/questions.js";
import { SOURCES } from "../js/rules.js";

const ask = (...topics) => questionAction().execute({ topics });

test("every question has an answer, and a real source or an open admission that there is none", () => {
  for (const [id, q] of Object.entries(QUESTIONS)) {
    assert.ok(q.ask && q.answer.length > 40, id);
    if (q.sources.length) q.sources.forEach((s) => assert.match(SOURCES[s]?.url ?? "", /^https:/, `${id}: ${s}`));
    else assert.match(q.answer, /no published rule/, id);
  }
});

test("a look-up gives the answer, the advice apart from it, and the links", () => {
  const { ok, answers } = ask("debts_and_loans");
  assert.ok(ok);
  assert.match(answers[0].answer, /only up to the property/);
  assert.match(answers[0].ourAdvice, /in writing/);
  assert.equal(answers[0].sources[0].url, SOURCES.cpc50.url);
});

test("repeats are answered once, and an unknown topic is refused, not guessed", () => {
  assert.equal(ask("joint_account", "joint_account").answers.length, 1);
  assert.equal(ask("tax_on_gold").ok, false);
  assert.equal(ask("constructor").ok, false);
  assert.equal(ask("none_of_these").ok, false);
  assert.equal(ask("none_of_these", "died_abroad").answers.length, 1);
});
