// What other agent sites may ask Afterword: general rules only, never a family's case.
import { papersAction } from "../js/papers-action.js";

export function registerActions(actions) {
  actions.register(papersAction({ availability: "bridge", callerOrigins: ["*"] }));
}
