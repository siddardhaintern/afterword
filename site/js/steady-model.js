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
 * :param onWait: Called with the seconds left when every model has reached its limit for the minute.
 * :param onRequest: Called with the exact text of each request before it goes to the provider.
 * :param patience: Milliseconds to wait for a reply to begin before trying the next model.
 * :param rest: Milliseconds to leave a busy model alone.
 */
export function steadyFetch({ fetch, onSwitch = () => {}, onWait = () => {}, onRequest = () => {}, longestWait = 65_000, breather = 5_000, patience = 8_000, rest = 300_000, pause = 1_500, now = Date.now }) {
  const restingUntil = new Map();

  const sleep = (ms, signal) => new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", stop); resolve(); }, ms);
    if (signal?.aborted) stop();
    else signal?.addEventListener("abort", stop, { once: true });
  });

  // Free limits are mostly per minute, and Google's refusal says when to come back.
  async function restFor(reply) {
    if (reply?.status !== 429) return rest;
    const text = await reply.clone().text().catch(() => "");
    const seconds = Number(text.match(/"retryDelay":\s*"([\d.]+)s"/)?.[1] ?? text.match(/retry in ([\d.]+)s/)?.[1]);
    return seconds ? seconds * 1000 + 500 : 60_000;
  }

  async function attempt(input, init, body, model, limit) {
    const own = new AbortController();
    const stop = () => own.abort(init.signal.reason);
    if (init.signal?.aborted) stop();
    init.signal?.addEventListener("abort", stop, { once: true });
    const sent = JSON.stringify({ ...body, model });
    onRequest(sent);
    const timer = limit && setTimeout(() => own.abort(new DOMException("The model did not start answering", "TimeoutError")), limit);
    try {
      return await fetch(input, { ...init, body: sent, signal: own.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  // A connection can also drop halfway through an answer. Reading the whole answer first
  // means a cut-off one is asked for again, and nobody sees half of it.
  async function whole(reply) {
    if (!reply.ok || !reply.body) return reply;
    return new Response(await reply.arrayBuffer(), { status: reply.status, statusText: reply.statusText, headers: reply.headers });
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
    let waits = 0;
    for (let i = 0; i < queue.length; i += 1) {
      const model = queue[i];
      const last = i === queue.length - 1;
      try {
        const reply = await attempt(input, init, body, model, last || !backups.length ? 0 : patience);
        if (reply.status === 429 && backups.length) {
          restingUntil.set(plain(model), now() + await restFor(reply));
          if (!last) continue;
          // Every model is at its limit. Wait for the first one to come back.
          const next = all.reduce((a, b) => (restingUntil.get(plain(b)) ?? 0) < (restingUntil.get(plain(a)) ?? 0) ? b : a);
          const wait = Math.max(0, (restingUntil.get(plain(next)) ?? 0) - now());
          if (waits >= 2 || wait > longestWait) return reply;
          waits += 1;
          onWait(Math.ceil(wait / 1000));
          await sleep(wait, init.signal);
          queue.push(next);
          continue;
        }
        if (last && BUSY.has(reply.status) && backups.length && waits < 2) {
          // The last model stumbled. That is usually brief, so give it a moment.
          waits += 1;
          await sleep(breather, init.signal);
          queue.push(model);
          continue;
        }
        if (!BUSY.has(reply.status) || last) {
          const answer = await whole(reply);
          if (reply.ok && plain(model) !== plain(body.model)) onSwitch({ from: plain(body.model), to: plain(model) });
          return answer;
        }
      } catch (error) {
        // The visitor or the page stopped it, or there is nothing left to try.
        // A TypeError is a dropped connection, or a busy reply the browser may not read.
        const dropped = error instanceof TypeError;
        if (init.signal?.aborted || !(dropped || error?.name === "TimeoutError")) throw error;
        if (last) {
          if (!dropped || waits >= 1) throw error;
          waits += 1;
          await sleep(breather, init.signal);
          queue.push(model);
          continue;
        }
        if (dropped) continue;
      }
      if (backups.length) restingUntil.set(plain(model), now() + rest);
      else await sleep(pause, init.signal);
    }
  };
}
