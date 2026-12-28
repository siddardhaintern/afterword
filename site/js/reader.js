// A small neural network that reads a sentence on this device. It was trained for Afterword on
// real lists of Indian banks and insurers. Nothing it reads leaves the page.
// How it was trained and tested: /training in the repository.

const TOKEN = /[\u0900-\u097f]+|[a-z]+(?:'[a-z]+)?|\d+|[^\s]/gu;
const KINDS = ["bank", "insurance", "mobile", "epf", "tax", "aadhaar"];
const NOMINEE = ["unsure", "yes", "no"];
const PER_WORD = 24, MAX_WORDS = 256;

/** Words with their place in the text. Must split exactly as training/gen.py does. */
export function words(text) {
  const clean = String(text).normalize("NFC").toLowerCase().replace(/[’‘]/g, "'");
  return [...clean.matchAll(TOKEN)].slice(0, MAX_WORDS).map((m) => ({ text: m[0], at: m.index, end: m.index + m[0].length }));
}

export class Reader {
  /** @param {ArrayBuffer} buffer the file written by training/train.py */
  constructor(buffer) {
    const size = new DataView(buffer).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
    Object.assign(this, { buckets: head.buckets, dim: head.dim, hidden: head.hidden, dil: head.dil, w: {} });
    let at = 4 + size;
    for (const [name, shape, scale] of head.t) {
      const n = shape.reduce((a, b) => a * b, 1);
      if (scale) { this.w[name] = Float32Array.from(new Int8Array(buffer, at, n), (v) => v * scale); at += n + ((4 - (n % 4)) % 4); }
      else { this.w[name] = new Float32Array(buffer.slice(at, at + n * 4)); at += n * 4; }
    }
  }

  /** Whole word plus its 2, 3 and 4 letter pieces, so a misspelt word still looks familiar. */
  pieces(word) {
    const s = `<${word}>`, out = [`=${word}`];
    for (const n of [2, 3, 4]) for (let i = 0; i + n <= s.length; i += 1) out.push(s.slice(i, i + n));
    return out.slice(0, PER_WORD).map((p) => {
      let h = 2166136261;
      for (let i = 0; i < p.length; i += 1) h = Math.imul(h ^ p.charCodeAt(i), 16777619) >>> 0;
      return 1 + (h % (this.buckets - 1));
    });
  }

  run(list) {
    const { dim, hidden, w } = this, T = list.length;
    let x = new Float32Array(T * dim);
    list.forEach((word, t) => {
      const ids = this.pieces(word.text);
      for (const id of ids) for (let d = 0; d < dim; d += 1) x[t * dim + d] += w["e.weight"][id * dim + d] / ids.length;
    });
    let width = dim;
    this.dil.forEach((gap, layer) => {
      const W = w[`c.${layer}.weight`], B = w[`c.${layer}.bias`], y = new Float32Array(T * hidden);
      for (let t = 0; t < T; t += 1) for (let o = 0; o < hidden; o += 1) {
        let sum = B[o];
        for (let k = 0; k < 3; k += 1) {
          const from = t + (k - 1) * gap;
          if (from < 0 || from >= T) continue;
          for (let i = 0; i < width; i += 1) sum += W[(o * width + i) * 3 + k] * x[from * width + i];
        }
        y[t * hidden + o] = Math.max(0, sum) + (layer ? x[t * hidden + o] : 0);
      }
      x = y; width = hidden;
    });
    const head = (name, size, t) => Array.from({ length: size }, (_, o) => {
      let sum = w[`${name}.bias`][o];
      for (let i = 0; i < hidden; i += 1) sum += w[`${name}.weight`][o * hidden + i] * x[t * hidden + i];
      return sum;
    });
    return list.map((_, t) => ({ tag: share(head("t", 13, t)), nominee: share(head("n", 3, t)) }));
  }

  /** Several readers, trained separately, vote. They make different mistakes, so the vote makes fewer. */
  static panel(buffers) {
    const all = buffers.map((b) => new Reader(b)), panel = Object.create(Reader.prototype);
    const add = (lists) => lists[0].map((_, i) => lists.reduce((sum, l) => sum + l[i], 0));
    panel.run = (list) => {
      const votes = all.map((r) => r.run(list));
      return list.map((_, t) => ({ tag: add(votes.map((v) => v[t].tag)), nominee: add(votes.map((v) => v[t].nominee)) }));
    };
    return panel;
  }

  /** What the text says the person had: [{type, text, at, end, nominee}]. */
  read(text) {
    const list = words(text), out = this.run(list), found = [];
    let open = null;
    out.forEach(({ tag: scores, nominee }, t) => {
      const tag = best(scores);
      const kind = tag ? KINDS[(tag - 1) >> 1] : null;
      if (open && (!kind || tag % 2 === 1 || kind !== open.type)) open = null;
      if (!kind) return;
      if (!open) found.push(open = { type: kind, at: list[t].at, end: 0, scores: [0, 0, 0] });
      open.end = list[t].end;
      nominee.forEach((v, i) => { open.scores[i] += v; });
    });
    return found.map(({ scores, ...f }) => ({ ...f, text: String(text).normalize("NFC").slice(f.at, f.end), nominee: ["bank", "insurance"].includes(f.type) ? NOMINEE[best(scores)] : "unsure" }));
  }
}
/** Turns raw scores into shares that add up to 1. */
const share = (list) => { const top = Math.max(...list), e = list.map((v) => Math.exp(v - top)), sum = e.reduce((a, b) => a + b, 0); return e.map((v) => v / sum); };
const best = (list) => list.indexOf(Math.max(...list));
