// Reads the text and numbers in an old Excel file (.xls, "BIFF8"), which several Indian banks still give.
// Part of Statement Reader, MIT licence. No dependencies, no formulas run, no macros read.

/** An .xls file is a small file system. Return the named streams in it. */
function streams(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), END = 0xfffffffa;
  const size = 1 << view.getUint16(30, true), at = (sector) => (sector + 1) * size;
  if (size !== 512 && size !== 4096) return {};
  const u32 = (p) => (p + 4 <= bytes.length ? view.getUint32(p, true) : 0xffffffff);
  const tables = [];
  for (let i = 0; i < 109; i++) { const s = u32(76 + i * 4); if (s < END) tables.push(s); }
  for (let s = u32(68), n = 0; s < END && n < 1000; n++) { for (let i = 0; i < size / 4 - 1; i++) { const t = u32(at(s) + i * 4); if (t < END) tables.push(t); } s = u32(at(s) + size - 4); }
  const next = (sector) => { const t = tables[Math.floor(sector / (size / 4))]; return t === undefined ? 0xffffffff : u32(at(t) + (sector % (size / 4)) * 4); };
  const chain = (first) => {
    const parts = [], seen = new Set();
    for (let s = first; s < END && !seen.has(s) && at(s) < bytes.length; s = next(s)) { seen.add(s); parts.push(bytes.subarray(at(s), at(s) + size)); }
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let to = 0;
    for (const p of parts) { all.set(p, to); to += p.length; }
    return all;
  };
  const list = chain(u32(48)), seen = new DataView(list.buffer), entries = [];
  for (let p = 0; p + 128 <= list.length; p += 128) {
    const name = new TextDecoder("utf-16le").decode(list.subarray(p, p + Math.max(0, Math.min(64, seen.getUint16(p + 64, true)) - 2)));
    entries.push({ name, type: list[p + 66], first: seen.getUint32(p + 116, true), length: seen.getUint32(p + 120, true) });
  }
  const root = entries.find((e) => e.type === 5), small = root ? chain(root.first) : new Uint8Array(), smallTable = chain(u32(60)), links = new DataView(smallTable.buffer);
  return Object.fromEntries(entries.filter((e) => e.type === 2).map((e) => [e.name, () => {
    if (e.length >= u32(56)) return chain(e.first).subarray(0, e.length);
    const out = new Uint8Array(e.length);
    for (let s = e.first, to = 0; s < END && to < e.length; to += 64) { out.set(small.subarray(s * 64, s * 64 + Math.min(64, e.length - to)), to); s = s * 4 + 4 <= smallTable.length ? links.getUint32(s * 4, true) : 0xffffffff; }
    return out;
  }]));
}

/** Shared strings can run on into the next record, even in the middle of a word. */
function sharedStrings(parts) {
  let part = 0, p = 8;
  const strings = [], count = new DataView(parts[0].buffer, parts[0].byteOffset).getUint32(4, true);
  const byte = () => { while (parts[part] && p >= parts[part].length) { part += 1; p = 0; } return parts[part]?.[p++] ?? 0; };
  const u16 = () => byte() | (byte() << 8);
  while (strings.length < count && part < parts.length) {
    const length = u16();
    let wide = byte();
    const runs = wide & 8 ? u16() : 0, extra = wide & 4 ? u16() + u16() * 65536 : 0;
    let text = "";
    for (let i = 0; i < length && part < parts.length; i++) {
      // The rest of a split string starts with its own note of how wide its letters are.
      if (p >= parts[part].length) { part += 1; p = 0; if (!parts[part]) break; wide = byte(); }
      text += String.fromCharCode(wide & 1 ? u16() : byte());
    }
    for (let i = 0; i < runs * 4 + extra && part < parts.length; i++) byte();
    strings.push(text);
  }
  return strings;
}

const RK = (n) => { const value = n & 2 ? n >> 2 : new DataView(new Uint32Array([0, n & 0xfffffffc]).buffer).getFloat64(0, true); return n & 1 ? value / 100 : value; };

/** @returns {{locked?: boolean, sheets?: string[][][]}}  Every cell as text. */
export function readOldExcel(bytes) {
  const found = streams(bytes);
  if (found.EncryptedPackage) return { locked: true };
  const book = (found.Workbook ?? found.Book)?.();
  if (!book) return {};
  const view = new DataView(book.buffer, book.byteOffset, book.byteLength), sheets = [];
  let strings = [], sheet = null, waiting = null;
  const put = (row, col, value) => { if (sheet && col < 256) (sheet[row] ??= [])[col] = String(value); };
  const label = (p, end) => { const n = view.getUint16(p, true), wide = book[p + 2] & 1; return new TextDecoder(wide ? "utf-16le" : "latin1").decode(book.subarray(p + 3, Math.min(end, p + 3 + n * (wide ? 2 : 1)))); };
  for (let at = 0; at + 4 <= book.length;) {
    const type = view.getUint16(at, true), length = view.getUint16(at + 2, true), p = at + 4;
    at = p + length;
    if (at > book.length) break;
    const place = () => [view.getUint16(p, true), view.getUint16(p + 2, true)];
    if (type === 0x2f) return { locked: true };
    if (type === 0x809) { sheet = view.getUint16(p + 2, true) === 0x10 ? [] : null; if (sheet) sheets.push(sheet); }
    else if (type === 0xfc) {
      const parts = [book.subarray(p, at)];
      while (at + 4 <= book.length && view.getUint16(at, true) === 0x3c) { const n = view.getUint16(at + 2, true); parts.push(book.subarray(at + 4, at + 4 + n)); at += 4 + n; }
      strings = sharedStrings(parts);
    } else if (type === 0xfd) put(...place(), strings[view.getUint32(p + 6, true)] ?? "");
    else if (type === 0x204 || type === 0xd6) put(...place(), label(p + 6, at));
    else if (type === 0x203) put(...place(), view.getFloat64(p + 6, true));
    else if (type === 0x27e) put(...place(), RK(view.getInt32(p + 6, true)));
    else if (type === 0xbd) { const [row, col] = place(); for (let i = 0; p + 4 + i * 6 + 6 <= at - 2; i++) put(row, col + i, RK(view.getInt32(p + 6 + i * 6, true))); }
    else if (type === 0x06) { if (view.getUint16(p + 12, true) === 0xffff) waiting = place(); else put(...place(), view.getFloat64(p + 6, true)); }
    else if (type === 0x207 && waiting) { put(...waiting, label(p, at)); waiting = null; }
  }
  return { sheets: sheets.map((rows) => Array.from(rows, (r) => Array.from(r ?? [], (c) => c ?? ""))) };
}
