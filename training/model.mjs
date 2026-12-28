// The reader as the site uses it, for score.mjs.
import { readFileSync } from "node:fs";
import { Reader } from "../site/js/reader.js";
import { understandWith } from "../site/js/listen.js";

const site = (name) => new URL(`../site/${name}`, import.meta.url);
const bytes = (name) => { const b = readFileSync(site(name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const reader = Reader.panel([bytes("reader-a.bin"), bytes("reader-b.bin")]);
const banks = JSON.parse(readFileSync(site("banks.json"), "utf8"));
export const understand = (sentence, today) => understandWith(reader, banks, sentence, today);
