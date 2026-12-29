// What other agent sites may ask Afterword: general rules only, never a family's case or statement.
// Each action's name, effect and callers are written out here, so a scanner or a person can check them without running anything.
import { bankDemandAction, statementLineAction } from "../js/money-actions.js";
import { papersAction } from "../js/papers-action.js";

export function registerActions(actions) {
  actions.register({ ...papersAction(), name: "papers_for_organisation", effect: "read", availability: "bridge", callerOrigins: ["*"] });
  actions.register({ ...bankDemandAction(), name: "look_up_rbi_rules", effect: "read", availability: "bridge", callerOrigins: ["*"] });
  actions.register({ ...statementLineAction(), name: "explain_statement_line", effect: "read", availability: "bridge", callerOrigins: ["*"] });
}
