const test = require("node:test");
const assert = require("node:assert");
const T = require("../tasks");
const make = (over) => T.normalize({ text: "x", ...over });

test("upgrades tasks saved by the first version", () => {
  assert.strictEqual(T.normalize({ text: "a", completed: true }).status, "done");
  assert.strictEqual(T.normalize({ text: "a", completed: false }).status, "todo");
  assert.strictEqual(T.normalize({ text: "  " }), null);
  assert.strictEqual(T.normalize(null), null);
  assert.strictEqual(T.normalize({ text: "a", priority: "urgent", due: "soon" }).due, "");
});

test("quick add", () => {
  assert.deepStrictEqual(T.parseQuick("Pay rent #home #bills !high"), { text: "Pay rent", tags: ["home", "bills"], priority: "high" });
  assert.deepStrictEqual(T.parseQuick("issue#4 wow!"), { text: "issue#4 wow!", tags: [] });
});

test("repeat dates", () => {
  assert.strictEqual(T.nextDate("2024-01-31", "monthly"), "2024-02-29");
  assert.strictEqual(T.nextDate("2024-12-31", "monthly"), "2025-01-31");
  assert.strictEqual(T.nextDate("2024-12-31", "daily"), "2025-01-01");
  assert.strictEqual(T.nextDate("2024-02-26", "weekly"), "2024-03-04");
});

test("finishing a repeating task adds one future copy", () => {
  const now = new Date(2024, 0, 20, 12);
  const task = make({ due: "2024-01-01", repeat: "weekly", steps: [{ text: "s", done: true }] });
  const after = T.move([task], task.id, "done", now);
  assert.strictEqual(after.length, 2);
  assert.strictEqual(after[1].due, "2024-01-22");
  assert.strictEqual(after[1].steps[0].done, false);
  const again = T.move(T.move(after, task.id, "todo", now), task.id, "done", now);
  assert.strictEqual(again.length, 2);
});

test("search, tag, due filters and sorting", () => {
  const tasks = [make({ text: "low", priority: "low", due: "2024-01-01" }), make({ text: "high", priority: "high", tags: ["Work"] }), make({ text: "today", due: "2024-01-05" })];
  const names = (options) => T.visible(tasks, options, "2024-01-05").map((task) => task.text);
  assert.deepStrictEqual(names({}), ["high", "today", "low"]);
  assert.deepStrictEqual(names({ sort: "due" }), ["low", "today", "high"]);
  assert.deepStrictEqual(names({ tag: "work" }), ["high"]);
  assert.deepStrictEqual(names({ due: "overdue" }), ["low"]);
  assert.deepStrictEqual(names({ due: "today" }), ["today"]);
  assert.deepStrictEqual(names({ search: "WORK" }), ["high"]);
});

test("stats", () => {
  const now = new Date(2024, 0, 10, 12);
  const tasks = [make({ status: "done", doneAt: "2024-01-09T00:00:00.000Z" }), make({ due: "2024-01-01" })];
  assert.deepStrictEqual(T.stats(tasks, now), { total: 2, done: 1, percent: 50, overdue: 1, week: 1 });
});

test("quick add understands days", () => {
  const wednesday = new Date(2026, 0, 7);
  const due = (text) => T.parseQuick(text, wednesday).due;
  assert.strictEqual(due("Call @today"), "2026-01-07");
  assert.strictEqual(due("Call @tomorrow"), "2026-01-08");
  assert.strictEqual(due("Call @fri"), "2026-01-09");
  assert.strictEqual(due("Call @wednesday"), "2026-01-14");
  assert.deepStrictEqual(T.parseQuick("Mail bob@monday.com", wednesday), { text: "Mail bob@monday.com", tags: [] });
});

test("a streak counts days in a row and survives an empty today", () => {
  const now = new Date(2026, 2, 10, 9);
  const done = (day) => make({ status: "done", doneAt: new Date(2026, 2, day, 20).toISOString() });
  assert.strictEqual(T.streak([], now), 0);
  assert.strictEqual(T.streak([done(9), done(8), done(8), done(6)], now), 2);
  assert.strictEqual(T.streak([done(7)], now), 0);
});
