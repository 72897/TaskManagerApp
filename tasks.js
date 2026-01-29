// Task rules with no DOM code, shared by the page and the Node tests.
(function (root) {
  const STATUSES = ["todo", "doing", "done"];
  const PRIORITIES = ["low", "medium", "high"];
  const REPEATS = ["none", "daily", "weekly", "monthly"];
  const DATE = /^\d{4}-\d{2}-\d{2}$/;

  const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  function today(now = new Date()) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  // Cleans anything read from storage or an imported file. Tasks saved by the
  // first version of the app only had { text, completed }.
  function normalize(raw) {
    const text = String(raw?.text ?? "").trim();
    if (!text) return null;
    const oneOf = (list, value, fallback) => (list.includes(value) ? value : fallback);
    return {
      id: String(raw.id || newId()),
      text: text.slice(0, 200),
      status: oneOf(STATUSES, raw.status, raw.completed ? "done" : "todo"),
      priority: oneOf(PRIORITIES, raw.priority, "medium"),
      due: DATE.test(raw.due) ? raw.due : "",
      repeat: oneOf(REPEATS, raw.repeat, "none"),
      tags: Array.isArray(raw.tags) ? [...new Set(raw.tags.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean))].slice(0, 5) : [],
      steps: Array.isArray(raw.steps)
        ? raw.steps.map((step) => ({ text: String(step?.text ?? "").trim(), done: Boolean(step?.done) })).filter((step) => step.text)
        : [],
      createdAt: raw.createdAt || new Date().toISOString(),
      doneAt: raw.doneAt || "",
    };
  }

  const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

  // "@friday" always means the next one, so on a Friday it is a week away
  function dateFor(word, now = new Date()) {
    const name = word.toLowerCase();
    const index = DAYS.findIndex((item) => item === name || item.slice(0, 3) === name);
    const add = name === "today" ? 0 : name === "tomorrow" ? 1 : ((index - now.getDay() + 6) % 7) + 1;
    return today(new Date(now.getFullYear(), now.getMonth(), now.getDate() + add));
  }

  // "Pay rent #home !high @friday" -> text, tags, priority and due date
  function parseQuick(input, now = new Date()) {
    const tags = [];
    let priority;
    let due;
    const text = input
      .replace(/(^|\s)@(today|tomorrow|sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?)\b/gi, (_, space, word) => ((due = dateFor(word, now)), space))
      .replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (_, space, tag) => (tags.push(tag), space))
      .replace(/(^|\s)!(low|medium|high)\b/gi, (_, space, level) => ((priority = level.toLowerCase()), space))
      .replace(/\s+/g, " ")
      .trim();
    return { text, tags, ...(priority && { priority }), ...(due && { due }) };
  }

  function nextDate(date, repeat) {
    const [year, month, day] = date.split("-").map(Number);
    if (repeat === "monthly") {
      const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate(); // 31 Jan -> 28/29 Feb
      return new Date(Date.UTC(year, month, Math.min(day, last))).toISOString().slice(0, 10);
    }
    return new Date(Date.UTC(year, month - 1, day + (repeat === "weekly" ? 7 : 1))).toISOString().slice(0, 10);
  }

  // Moves a task and, when a repeating one is finished, adds its next occurrence
  function move(tasks, id, status, now = new Date()) {
    const task = tasks.find((item) => item.id === id);
    if (!task || task.status === status) return tasks;
    const moved = { ...task, status, doneAt: status === "done" ? now.toISOString() : "" };
    const result = tasks.map((item) => (item.id === id ? moved : item));
    if (status === "done" && task.repeat !== "none") {
      moved.repeat = "none"; // reopening it must not create a second copy
      let due = task.due || today(now);
      do due = nextDate(due, task.repeat);
      while (due <= today(now));
      result.push({ ...task, id: newId(), status: "todo", due, doneAt: "", createdAt: now.toISOString(), steps: task.steps.map((step) => ({ ...step, done: false })) });
    }
    return result;
  }

  function visible(tasks, { search = "", tag = "", due = "", sort = "priority" } = {}, date = today()) {
    const term = search.trim().toLowerCase();
    const list = tasks.filter(
      (task) =>
        (!term || `${task.text} ${task.tags.join(" ")}`.toLowerCase().includes(term)) &&
        (!tag || task.tags.includes(tag)) &&
        (!due || (task.due && task.status !== "done" && (due === "overdue" ? task.due < date : task.due === date)))
    );
    const byDue = (a, b) => (a.due || "9999").localeCompare(b.due || "9999");
    const byPriority = (a, b) => PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority);
    const order = {
      priority: (a, b) => byPriority(a, b) || byDue(a, b),
      due: (a, b) => byDue(a, b) || byPriority(a, b),
      newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    };
    return list.sort(order[sort]);
  }

  // Today may still be empty: the row only breaks when a whole day went by
  function streak(tasks, now = new Date()) {
    const days = new Set(tasks.filter((task) => task.doneAt).map((task) => today(new Date(task.doneAt))));
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!days.has(today(day))) day.setDate(day.getDate() - 1);
    let length = 0;
    while (days.has(today(day))) {
      length++;
      day.setDate(day.getDate() - 1);
    }
    return length;
  }

  function stats(tasks, now = new Date()) {
    const date = today(now);
    const week = new Date(now.getTime() - 7 * 86400000).toISOString();
    const done = tasks.filter((task) => task.status === "done");
    return {
      total: tasks.length,
      done: done.length,
      percent: tasks.length ? Math.round((done.length / tasks.length) * 100) : 0,
      overdue: tasks.filter((task) => task.status !== "done" && task.due && task.due < date).length,
      week: done.filter((task) => task.doneAt >= week).length,
    };
  }

  const api = { STATUSES, PRIORITIES, REPEATS, today, normalize, parseQuick, nextDate, move, visible, stats, streak };
  if (typeof module !== "undefined") module.exports = api;
  else root.Tasks = api;
})(typeof self !== "undefined" ? self : this);
