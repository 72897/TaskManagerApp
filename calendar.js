// Writes tasks with a due date as an iCalendar file (RFC 5545).
(function (root) {
  const escape = (text) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  const RULES = { daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY" };

  // Lines may be at most 75 bytes long; the rest continues after a space
  function fold(line) {
    const encoder = new TextEncoder();
    let result = "";
    let size = 0;
    for (const character of line) {
      const bytes = encoder.encode(character).length;
      if (size + bytes > 75) {
        result += "\r\n ";
        size = 1;
      }
      result += character;
      size += bytes;
    }
    return result;
  }

  function toCalendar(tasks, now = new Date()) {
    const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
    const events = tasks
      .filter((task) => task.due && task.status !== "done")
      .flatMap((task) => [
        "BEGIN:VEVENT",
        `UID:${task.id}@task-board`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${task.due.replaceAll("-", "")}`,
        `SUMMARY:${escape(task.text)}`,
        ...(task.tags.length ? [`CATEGORIES:${task.tags.map(escape).join(",")}`] : []),
        ...(RULES[task.repeat] ? [`RRULE:FREQ=${RULES[task.repeat]}`] : []),
        "END:VEVENT",
      ]);
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Task board//EN", ...events, "END:VCALENDAR", ""].map(fold).join("\r\n");
  }

  if (typeof module !== "undefined") module.exports = { toCalendar };
  else root.toCalendar = toCalendar;
})(typeof self !== "undefined" ? self : this);
