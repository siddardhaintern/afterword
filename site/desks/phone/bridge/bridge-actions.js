// Public facts only, so any site may read them.
import { FACTS } from "../facts.js";

export function registerActions(actions) {
  actions.register({
    name: "get_bereavement_rules",
    description: "Read what this organisation needs after a death: opening hours, first step, papers with and without a nominee, timing, whether the phone number must stay active, and this page's link. Changes nothing. Call it before answering any question.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => FACTS,
  });
}
