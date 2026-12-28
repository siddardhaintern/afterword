// What other agent sites may ask Afterword: general rules only, never a family's case or statement.
import { bankDemandAction, statementLineAction } from "../js/money-actions.js";
import { papersAction } from "../js/papers-action.js";

export function registerActions(actions) {
  for (const make of [papersAction, bankDemandAction, statementLineAction]) actions.register(make({ availability: "bridge", callerOrigins: ["*"] }));
}
