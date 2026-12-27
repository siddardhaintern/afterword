// General papers look-up. Uses no case data, so the page and other sites can share it.
import { AMOUNT, NOMINEE, SOURCES, TYPES, papersFor } from "./rules.js";

export function papersAction(extra = {}) {
  return {
    name: "papers_for_organisation",
    description: "Look up the papers an Indian family needs for one kind of organisation after a death, how long it may take, and the rule's source. General information: reads nothing about this family. For a bank, the answer depends on the nominee, the amount and whether it is a co-operative.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["type"],
      properties: {
        type: { type: "string", enum: Object.keys(TYPES), description: "Kind of organisation." },
        nominee: { type: "string", enum: NOMINEE, description: "Whether a nominee is registered. Banks only." },
        amount: { type: "string", enum: AMOUNT, description: "Rough total at that bank. Banks only." },
        cooperative: { type: "boolean", description: "True for a co-operative bank." },
      },
    },
    execute: (args) => {
      const { papers, note, timing, source } = papersFor({ nominee: "unsure", amount: "unsure", cooperative: false, ...args });
      return { kind: TYPES[args.type].name, papers, note, timing, source: source ? SOURCES[source] : null };
    },
    ...extra,
  };
}
