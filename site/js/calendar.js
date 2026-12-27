// Writes the plan's dates as a calendar file. It holds no names and no organisations'
// account numbers, because calendars are often shared or synced.
import { addDays } from "./plan.js";

const plain = (s) => s.replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
const day = (iso) => iso.replaceAll("-", "");

// Calendar lines may hold 75 bytes; longer ones continue after a space.
function fold(line) {
  const bytes = new TextEncoder();
  let out = "";
  let size = 0;
  for (const c of line) {
    const n = bytes.encode(c).length;
    if (size + n > 74) { out += "\r\n "; size = 1; }
    out += c;
    size += n;
  }
  return out;
}

export function datesIn(plan) {
  const dates = [];
  for (const s of plan) {
    if (s.state === "done") continue;
    if (s.due) dates.push({ id: s.id, on: s.due, title: "Last free day to register the death", note: s.note });
    if (s.clock) dates.push({ id: `${s.id}-late`, on: addDays(s.clock.due, 1), title: `Has ${s.label} settled the claim?`, note: "The bank's 15 calendar days are over. If the money has not come, Afterword can write the letter that asks for the reasons and the interest." });
  }
  return dates;
}

export function calendar(plan, today) {
  const events = datesIn(plan).flatMap((d) => [
    "BEGIN:VEVENT", `UID:${d.id}-${day(d.on)}@afterword`, `DTSTAMP:${day(today)}T000000Z`, `DTSTART;VALUE=DATE:${day(d.on)}`, `DTEND;VALUE=DATE:${day(addDays(d.on, 1))}`,
    `SUMMARY:${plain(d.title)}`, `DESCRIPTION:${plain(d.note)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${plain(d.title)}`, "TRIGGER:-P1D", "END:VALARM", "END:VEVENT",
  ]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Afterword//Plan//EN", ...events, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
