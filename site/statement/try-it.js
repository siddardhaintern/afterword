// The example on this page. Kept in its own file so that the page can forbid inline scripts.
import { readText } from "./open-file.js";
import { whatIsThis } from "./find-money.js";
const $ = (id) => document.getElementById(id);
function read() {
  const { rows = [], checked = 0, agree = 0 } = readText($("text").value) ?? {};
  $("result").textContent = rows.length ? `${rows.length} rows. ${agree} of ${checked} balances add up.` : "No line with a date and an amount.";
  $("rows").textContent = rows.map((r) => JSON.stringify({ ...r, whatIsThis: whatIsThis(r) })).join("\n");
}
$("text").addEventListener("input", read);
read();
