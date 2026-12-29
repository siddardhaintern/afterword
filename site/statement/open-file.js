// Opens a bank statement on this device: PDF, Excel, CSV or text. Nothing is uploaded.
// Part of Statement Reader, MIT licence. PDF files are read with Mozilla's PDF.js (Apache 2.0, in ./pdfjs/).
import { cellsFrom, fromLines, fromTable, fromWords } from "./read-statement.js";
import { readOldExcel } from "./old-excel.js";

let pdfjs;
/** Load the PDF reader early, so that a statement can be read with the internet off. */
export async function preparePdf() {
  pdfjs ??= loadPdf();
  return pdfjs.catch((error) => { pdfjs = undefined; throw error; });
}

async function loadPdf() {
  const lib = await import("./pdfjs/pdf.min.mjs"), worker = new URL("./pdfjs/pdf.worker.min.mjs", import.meta.url).href;
  lib.GlobalWorkerOptions.workerSrc = worker;
  // In a browser, keep the worker in memory. Otherwise each file would fetch it again, and fail offline.
  if (typeof document !== "undefined") {
    const response = await fetch(worker);
    if (!response.ok) throw new Error(`The PDF worker answered ${response.status}`);
    lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([await response.text()], { type: "text/javascript" }));
  }
  return lib;
}

export class StatementError extends Error {}

async function readPdf(bytes, askPassword) {
  let lib;
  try { lib = await preparePdf(); } catch { throw new StatementError("The PDF reader could not load. Check your connection, then try again."); }
  const task = lib.getDocument({ data: bytes, verbosity: 0 });
  task.onPassword = async (give, reason) => {
    const word = await askPassword(reason === 2);
    if (word === null) task.destroy(); else give(word);
  };
  let doc;
  try { doc = await task.promise; } catch (error) {
    if (/password|destroy/i.test(`${error?.name} ${error?.message}`)) throw new StatementError("This file needs its password. Banks often use the date of birth, or part of the name with it.");
    throw new StatementError("This PDF could not be opened. It may be damaged. Try downloading it again from the bank.");
  }
  const words = [];
  for (let page = 1; page <= Math.min(doc.numPages, 200); page++) {
    const sheet = await doc.getPage(page);
    const high = sheet.view[3];
    for (const i of (await sheet.getTextContent()).items) if (i.str?.trim()) words.push({ page, x: i.transform[4], y: high - i.transform[5], w: i.width, s: i.str });
  }
  task.destroy();
  if (words.length < 20) throw new StatementError("This PDF is a photo or scan, so there is no text to read. Use the statement downloaded from net banking or the bank's app.");
  return fromWords(words);
}

/** Read the files inside a .xlsx, which is a zip. */
async function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), files = {};
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new StatementError("This Excel file could not be opened. Save it as CSV and try again.");
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const [method, size, nameLength, extra, comment, start] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true), view.getUint32(at + 42, true)];
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (/sharedStrings\.xml$|worksheets\/sheet\d+\.xml$/.test(name)) {
      const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
      const body = bytes.subarray(from, from + size);
      files[name] = method === 0 ? new TextDecoder().decode(body) : await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    at += 46 + nameLength + extra + comment;
  }
  return files;
}

const plain = (xml) => xml.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&amp;/g, "&");
const DAY_ZERO = Date.UTC(1899, 11, 30);
/** Find the statement in the sheets of an Excel file. Each cell is text. */
function fromSheets(sheets) {
  for (const table of sheets) {
    // Excel keeps dates as a count of days. Turn them back only in a column headed as a date.
    const dates = new Set();
    const read = fromTable(table.map((cells) => cells.map((c, i) => {
      if (/date/i.test(c) && c.length < 25) dates.add(i);
      if (dates.has(i) && /^\d{5}(\.\d+)?$/.test(c)) return new Date(DAY_ZERO + Math.floor(Number(c)) * 86400000).toISOString().slice(0, 10);
      // It also keeps 9564.12 as 9564.120000000001, and a long reference as 4.12E+11.
      return /^-?\d+\.\d{3,}$/.test(c) ? Number(c).toFixed(2) : /^-?\d(\.\d+)?E[+-]?\d+$/i.test(c) ? String(Math.round(Number(c) * 100) / 100) : c;
    })));
    if (read?.rows.length) return read;
  }
  return null;
}

async function readExcel(bytes) {
  const files = await unzip(bytes);
  const strings = [...(files["xl/sharedStrings.xml"] ?? "").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => plain(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, "")));
  return fromSheets(Object.keys(files).filter((n) => n.includes("worksheets")).sort().map((name) =>
    [...files[name].matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
      const cells = [];
      for (const [, attributes, inside = ""] of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const letters = /r="([A-Z]+)/.exec(attributes)?.[1] ?? "";
        const col = letters ? [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : cells.length;
        const type = /t="(\w+)"/.exec(attributes)?.[1], value = /<v[^>]*>([\s\S]*?)<\/v>/.exec(inside)?.[1];
        cells[col] = type === "s" ? strings[Number(value)] ?? "" : type === "inlineStr" ? plain(inside) : plain(value ?? "");
      }
      return Array.from(cells, (c) => c ?? "");
    })));
}

export function readText(text) {
  if (/<table/i.test(text)) {
    const table = [...text.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => plain(c[1]).replace(/&nbsp;/g, " ").trim()));
    const read = fromTable(table);
    if (read?.rows.length) return read;
  }
  const byTable = fromTable(cellsFrom(text));
  return byTable?.rows.length ? byTable : fromLines(text.split("\n"));
}

/**
 * @param {File} file
 * @param {(wrong: boolean) => Promise<string|null>} askPassword  Null means the person gave up.
 */
export async function openStatement(file, askPassword = async () => null) {
  if (file.size > 25e6) throw new StatementError("This file is larger than 25 MB. Download the statement for a shorter period.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const starts = (...codes) => codes.every((c, i) => bytes[i] === c);
  let read;
  if (new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF")) read = await readPdf(bytes, askPassword);
  else if (starts(0x50, 0x4b)) read = await readExcel(bytes);
  else if (starts(0xd0, 0xcf)) {
    let old = {};
    try { old = readOldExcel(bytes); } catch { /* damaged: say so below */ }
    if (old.locked) throw new StatementError("This Excel file has a password. Open it with the password, save it as CSV, and try again. Or use the PDF: I can open a PDF that has a password.");
    if (!old.sheets) throw new StatementError("This Excel file could not be opened. Save it as CSV or .xlsx and try again.");
    read = fromSheets(old.sheets);
  }
  else if (starts(0xff, 0xd8) || starts(0x89, 0x50) || /^image\//.test(file.type)) throw new StatementError("This is a photo. Use the PDF from net banking or the bank's app, or copy the text and paste it.");
  else read = readText(new TextDecoder(starts(0xff, 0xfe) ? "utf-16le" : "utf-8").decode(bytes));
  if (!read?.rows.length) throw new StatementError("I could not find any transactions in this file. Check that it is a bank statement, or paste the lines instead.");
  return read;
}
