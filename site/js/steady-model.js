// Keeps the assistant answering when a provider's model is busy.
// Free models are often overloaded. The key and the provider stay the same; only the model
// changes, and only for Google AI Studio, whose lighter models take the same key.

const BACKUPS = {
  "generativelanguage.googleapis.com": ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3-flash-preview"],
};
const BUSY = new Set([429, 500, 502, 503, 504]);
const plain = (model) => String(model || "").replace(/^models\//, "");

/**
 * Wrap fetch. Everything except a chat completion passes straight through.
 *
 * :param fetch: The fetch to wrap.
 * :param onSwitch: Called with {from, to} when another model answers instead.
 * :param patience: Milliseconds to wait for a reply to begin before trying the next model.
 * :param rest: Milliseconds to leave a busy model alone.
 */
export function steadyFetch({ fetch, onSwitch = () => {}, patience = 12_000, rest = 300_000, pause = 1_500, now = Date.now }) {
  const restingUntil = new Map();

  async function attempt(input, init, body, model, limit) {
    const own = new AbortController();
    const stop = () => own.abort(init.signal.reason);
    if (init.signal?.aborted) stop();
    init.signal?.addEventListener("abort", stop, { once: true });
    const timer = limit && setTimeout(() => own.abort(new DOMException("The model did not start answering", "TimeoutError")), limit);
    try {
      return await fetch(input, { ...init, body: JSON.stringify({ ...body, model }), signal: own.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  return async function steady(input, init) {
    let url;
    let body;
    try {
      url = new URL(typeof input === "string" ? input : input.href);
      if (init?.method !== "POST" || !url.pathname.endsWith("/chat/completions")) return fetch(input, init);
      body = JSON.parse(init.body);
    } catch {
      return fetch(input, init);
    }
    const backups = (BACKUPS[url.host] || []).filter((m) => m !== plain(body.model));
    // Without backups, the same model gets one more try.
    const all = backups.length ? [body.model, ...backups] : [body.model, body.model];
    const awake = all.filter((m) => !(restingUntil.get(plain(m)) > now()));
    const queue = awake.length ? awake : all;
    for (const [i, model] of queue.entries()) {
      const last = i === queue.length - 1;
      try {
        const reply = await attempt(input, init, body, model, last || !backups.length ? 0 : patience);
        if (!BUSY.has(reply.status) || last) {
          if (reply.ok && plain(model) !== plain(body.model)) onSwitch({ from: plain(body.model), to: plain(model) });
          return reply;
        }
      } catch (error) {
        // The visitor or the page stopped it, or there is nothing left to try.
        if (init.signal?.aborted || last || error?.name !== "TimeoutError") throw error;
      }
      if (backups.length) restingUntil.set(plain(model), now() + rest);
      else await new Promise((resolve) => setTimeout(resolve, pause));
    }
  };
}
