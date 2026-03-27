# Task board

A kanban board that runs in the browser and needs no account.

## The problem it solves

To-do lists turn into one long column. After a week nobody can see what is urgent, what is in progress and what is already late.

**What users run into**

- Urgent and unimportant tasks look the same
- Repeating tasks have to be typed again every week
- Most task tools want an account before the first task can be added

## Features

- Three columns, with tasks moved by dragging or by button
- Keyboard shortcuts: `n` for a new task, `/` for the search
- Quick add: typing `Pay rent !high #home` sets the priority and the tag
- Priorities, tags, due dates, overdue marks and subtasks
- Tasks that repeat daily, weekly or monthly
- Search, filters, sorting and progress figures
- Due dates can be exported as a calendar file
- Export and import as a file, because everything is saved only in your browser

## Built with

- HTML, CSS and JavaScript, no libraries
- Browser storage

## Run it locally

```bash
git clone https://github.com/72897/TaskManagerApp.git
cd TaskManagerApp
npx serve .
```

Then open the address it prints and go to `/hub.html`. There is nothing to install or build.

Tests: `node --test`

## Author

Kunal Singh, [github.com/72897](https://github.com/72897)
