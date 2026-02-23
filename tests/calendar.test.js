const test = require("node:test");
const assert = require("node:assert");
const { normalize } = require("../tasks");
const { toCalendar } = require("../calendar");

test("only open tasks with a due date are written", () => {
  const text = toCalendar([
    normalize({ text: "Pay rent, water; gas", due: "2026-02-01", repeat: "monthly", tags: ["home"] }),
    normalize({ text: "No date" }),
    normalize({ text: "Finished", due: "2026-02-01", status: "done" }),
  ]);
  assert.strictEqual(text.match(/BEGIN:VEVENT/g).length, 1);
  assert.match(text, /DTSTART;VALUE=DATE:20260201\r\n/);
  assert.match(text, /SUMMARY:Pay rent\\, water\\; gas\r\n/);
  assert.match(text, /RRULE:FREQ=MONTHLY/);
  assert.match(text, /CATEGORIES:home/);
});

test("long lines are folded at 75 bytes without breaking a character", () => {
  const text = toCalendar([normalize({ text: "é".repeat(120), due: "2026-02-01" })]);
  for (const line of text.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.ok(text.replaceAll("\r\n ", "").includes("é".repeat(120)));
});
