// The example on this page. Kept in its own file so that the page can forbid inline scripts.
import { needToKnow } from "./need-to-know.js";
const fields = { name: "Name", date: "Date", address: "Address", allergy: "Allergy" };
const rules = needToKnow({ fields, allow: { bakery: ["name", "date", "allergy"], courier: ["name", "address"] } });
const record = { name: "Asha Example", date: "14 March", address: "12 Sample Road", allergy: "nut allergy" };
const $ = (id) => document.getElementById(id);
function check() {
  const found = rules.leaks($("recipient").value, $("text").value, record).map((key) => fields[key].toLowerCase());
  $("result").textContent = found.length ? `Hold it. This recipient does not need: ${found.join(", ")}.` : "Fine to send. No withheld fact was found.";
}
$("recipient").addEventListener("change", check);
$("text").addEventListener("input", check);
check();
