const $ = (id) => document.getElementById(id);
const COLUMNS = { todo: "To do", doing: "In progress", done: "Done" };

let tasks = load();
let undo = null;
let toastTimer;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem("tasks"));
    return Array.isArray(saved) ? saved.map(Tasks.normalize).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function update(next) {
  tasks = next;
  localStorage.setItem("tasks", JSON.stringify(tasks));
  render();
}

function make(tag, { text, className, label, onClick, ...rest } = {}) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  if (label) node.setAttribute("aria-label", label);
  if (onClick) node.addEventListener("click", onClick);
  if (tag === "button") node.type = "button";
  return Object.assign(node, rest);
}

function toast(message, action) {
  clearTimeout(toastTimer);
  $("toast").replaceChildren(message);
  if (action) $("toast").append(make("button", { text: "Undo", onClick: action }));
  $("toast").hidden = false;
  toastTimer = setTimeout(() => ($("toast").hidden = true), 6000);
}

function remove(task) {
  undo = tasks;
  update(tasks.filter((item) => item.id !== task.id));
  toast(`Deleted "${task.text}"`, () => {
    update(undo);
    $("toast").hidden = true;
  });
}

function toggleStep(task, index) {
  const steps = task.steps.map((step, i) => (i === index ? { ...step, done: !step.done } : step));
  update(tasks.map((item) => (item.id === task.id ? { ...item, steps } : item)));
}

function card(task) {
  const date = Tasks.today();
  const node = make("article", { className: `card ${task.priority}`, draggable: true });
  node.addEventListener("dragstart", (event) => {
    event.dataTransfer.setData("text/plain", task.id);
    event.dataTransfer.effectAllowed = "move";
  });

  const meta = make("div", { className: "meta" });
  if (task.due) {
    const late = task.status !== "done" && task.due < date;
    const label = task.due === date ? "Today" : new Date(`${task.due}T12:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    meta.append(make("span", { text: late ? `Overdue: ${label}` : label, className: late ? "late" : "" }));
  }
  if (task.repeat !== "none") meta.append(make("span", { text: `Repeats ${task.repeat}` }));
  for (const tag of task.tags) meta.append(make("span", { text: `#${tag}` }));
  if (task.steps.length) meta.append(make("span", { text: `${task.steps.filter((step) => step.done).length}/${task.steps.length} steps` }));

  const steps = make("ul", { className: "steps" });
  task.steps.forEach((step, index) => {
    const row = make("li");
    const label = make("label");
    const box = make("input", { type: "checkbox", checked: step.done });
    box.addEventListener("change", () => toggleStep(task, index));
    label.append(box, step.text);
    row.append(label);
    steps.append(row);
  });

  const move = (status) => update(Tasks.move(tasks, task.id, status));
  const actions = make("div", { className: "actions" });
  if (task.status === "done") actions.append(make("button", { text: "Undo", onClick: () => move("todo") }));
  else {
    if (task.status === "todo") actions.append(make("button", { text: "Start", onClick: () => move("doing") }));
    actions.append(make("button", { text: "Complete", onClick: () => move("done") }));
  }
  actions.append(make("button", { text: "Edit", onClick: () => edit(task) }), make("button", { text: "Delete", className: "danger", onClick: () => remove(task) }));

  node.append(make("h3", { text: task.text }), meta, steps, actions);
  return node;
}

function render() {
  const tags = [...new Set(tasks.flatMap((task) => task.tags))].sort();
  const chosen = tags.includes($("tag").value) ? $("tag").value : "";
  $("tag").replaceChildren(new Option("All tags", ""), ...tags.map((tag) => new Option(`#${tag}`, tag)));
  $("tag").value = chosen;

  const shown = Tasks.visible(tasks, { search: $("search").value, tag: chosen, due: $("dueFilter").value, sort: $("sort").value });
  $("board").replaceChildren(
    ...Tasks.STATUSES.map((status) => {
      const list = shown.filter((task) => task.status === status);
      const column = make("div", { className: "column" });
      column.append(make("h2", { text: `${COLUMNS[status]} (${list.length})` }), ...list.map(card));
      if (!list.length) column.append(make("p", { text: "Drop tasks here", className: "empty" }));
      column.addEventListener("dragover", (event) => {
        event.preventDefault();
        column.classList.add("over");
      });
      column.addEventListener("dragleave", (event) => {
        if (!column.contains(event.relatedTarget)) column.classList.remove("over");
      });
      column.addEventListener("drop", (event) => {
        event.preventDefault();
        column.classList.remove("over");
        update(Tasks.move(tasks, event.dataTransfer.getData("text/plain"), status));
      });
      return column;
    })
  );

  const { total, done, percent, overdue, week } = Tasks.stats(tasks);
  const bar = make("div", { className: "bar" });
  const fill = make("div");
  fill.style.width = `${percent}%`;
  bar.append(fill);
  $("stats").replaceChildren(make("span", { text: `${done} of ${total} done (${percent}%)` }), bar, make("span", { text: `${overdue} overdue` }), make("span", { text: `${week} finished in 7 days` }));
  const days = Tasks.streak(tasks);
  if (days > 1) $("stats").append(make("strong", { text: `${days} days in a row` }));
}

function edit(task) {
  const dialog = $("editor");
  const { elements } = dialog.querySelector("form");
  for (const field of ["text", "priority", "due", "repeat"]) elements[field].value = task[field];
  elements.tags.value = task.tags.join(", ");
  elements.steps.value = task.steps.map((step) => step.text).join("\n");
  dialog.returnValue = "";
  dialog.onclose = () => {
    if (dialog.returnValue !== "save") return;
    const steps = elements.steps.value.split("\n").map((text) => ({ text, done: task.steps.some((step) => step.done && step.text === text.trim()) }));
    const changed = Tasks.normalize({
      ...task,
      text: elements.text.value,
      priority: elements.priority.value,
      due: elements.due.value,
      repeat: elements.repeat.value,
      tags: elements.tags.value.split(","),
      steps,
    });
    if (changed) update(tasks.map((item) => (item.id === task.id ? changed : item)));
  };
  dialog.showModal();
}

$("addForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const task = Tasks.normalize({ priority: $("priority").value, due: $("due").value, repeat: $("repeat").value, ...Tasks.parseQuick($("text").value) });
  if (!task) return;
  event.target.reset();
  update([...tasks, task]);
  $("text").focus();
});

document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || $("editor").open) return;
  if (event.target.matches("input, select, textarea")) {
    if (event.key === "Escape") event.target.blur();
    return;
  }
  const field = { n: "text", "/": "search" }[event.key];
  if (!field) return;
  event.preventDefault(); // or the key itself would be typed into the field
  $(field).focus();
});

for (const id of ["search", "tag", "dueFilter", "sort"]) $(id).addEventListener("input", render);

function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  make("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$("export").addEventListener("click", () => download(`tasks-${Tasks.today()}.json`, "application/json", JSON.stringify(tasks, null, 2)));
$("calendar").addEventListener("click", () => {
  if (!tasks.some((task) => task.due && task.status !== "done")) return toast("No open task has a due date");
  download("tasks.ics", "text/calendar", toCalendar(tasks));
});
$("clearDone").addEventListener("click", () => {
  const left = tasks.filter((task) => task.status !== "done");
  const removed = tasks.length - left.length;
  if (!removed) return toast("No finished tasks to clear");
  undo = tasks;
  update(left);
  toast(`Cleared ${removed} finished ${removed === 1 ? "task" : "tasks"}`, () => {
    update(undo);
    $("toast").hidden = true;
  });
});
$("import").addEventListener("click", () => $("importFile").click());
$("importFile").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data)) throw new Error();
    const known = new Set(tasks.map((task) => task.id));
    const added = data.map(Tasks.normalize).filter((task) => task && !known.has(task.id) && known.add(task.id));
    update([...tasks, ...added]);
    toast(`Imported ${added.length} tasks`);
  } catch {
    toast("That file is not a task export");
  }
});

render();
