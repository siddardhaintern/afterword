import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerActions } from "../bridge/bridge-actions.js";

const shared = [];
registerActions({ register: (action) => shared.push(action) });

test("other sites get three read-only look-ups and nothing else", () => {
  assert.deepEqual(shared.map((a) => a.name), ["papers_for_organisation", "look_up_rbi_rules", "explain_statement_line"]);
  for (const a of shared) assert.deepEqual([a.effect, a.availability, a.callerOrigins], ["read", "bridge", ["*"]]);
});

test("each shared look-up answers from what it is given", async () => {
  const [papers, rules, line] = shared;
  assert.ok((await papers.execute({ type: "bank", nominee: "yes" })).papers.length);
  const { ok, points } = await rules.execute({ said: "They want a succession certificate", nominee: "yes" });
  assert.equal(ok, true);
  assert.equal(points[0].verdict, "not allowed");
  assert.equal((await line.execute({ text: "PMJJBY RENEWAL", direction: "out", amount: 436 })).ok, true);
});

test("consent cards say the sample desks are ours and never call one a bank", () => {
  const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  const labels = Object.entries(read("../afterword.network.json").link_labels).filter(([url]) => url.includes("/desks/"));
  assert.equal(labels.length, 3);
  for (const text of [...labels.map(([, label]) => label), ...["bank", "insurer", "phone"].map((id) => read(`../desks/${id}/agent-manifest.json`).brand)]) {
    assert.match(text, /Afterword's sample desk/);
    assert.doesNotMatch(text, /\bbank\b/i);
  }
});
