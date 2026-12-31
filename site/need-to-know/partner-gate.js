// Partner Gate, part of Need to Know. MIT licence. For sites on the Open Agentic Web
// runtime (the challenge's neuro-san-web). It changes no runtime file.
//
// Reads each request to a partner site before it leaves, and can stop it. The rule runs
// here, in code, so it holds even when the model ignores its instructions. The assistant is
// told why, and may ask again with less. It also refuses to call a partner when there is no
// way to ask the visitor, or when the partner would run code that nobody has pinned.

/**
 * Wrap the runtime's partner calls.
 *
 * :param engine: The runtime's engine.
 * :param ask: Called with {network, text, refusal: ""}. The text holds the message and any structured data. Set refusal to a sentence to stop the request.
 * :param releaseRemoteBudget: The runtime's own function that hands an unused call back.
 */
export function guardPartners(engine, { ask, releaseRemoteBudget }) {
  // Without a consent card the runtime would allow the call. No question asked means no.
  if (engine.requestConsent) {
    const consent = engine.requestConsent.bind(engine);
    engine.requestConsent = async (...args) => (typeof engine.onConsent === "function" ? consent(...args) : "decline");
  }
  const resolve = engine.resolveRemote.bind(engine);
  engine.resolveRemote = async (...args) => {
    const session = await resolve(...args);
    return {
      func: () => session.func(),
      invoke: (request, options) => {
        const check = { network: session.network.name, text: [request.user_message.text, ...(Object.keys(request.sly_data ?? {}).length ? [JSON.stringify(request.sly_data)] : [])].join("\n"), refusal: "" };
        if (session.bundleUrl && !session.integrity) check.refusal = "Not sent. This partner would run its own code here without a fingerprint to check it against.";
        else ask(check);
        if (!check.refusal) return session.invoke(request, options);
        // Each partner may be asked once per question. This one was not asked, so give the
        // place back, as the runtime does when the visitor declines.
        const counted = options?.composition?.peerCalls;
        const key = [...(counted?.keys() ?? [])].find((k) => k.split(/[/:]/).at(-1) === check.network);
        if (key) releaseRemoteBudget(options.composition, key);
        throw new Error(check.refusal);
      },
    };
  };
}
