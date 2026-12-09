import assert from "node:assert/strict";
import test from "node:test";

import { doneCategoryIds, statusRows } from "./board-status.ts";

const cat = (id, name, extra = {}) => ({ id, key: null, name, color: "gray", countsAsDone: false, ...extra });
const todo = cat("todo", "To Do", { key: "todo" });
const review = cat("review", "Review", { key: "review" });
const done = cat("done", "Done", { key: "done", color: "green", countsAsDone: true });
const logbook = cat("logbook", "LogBook", { countsAsDone: true });
const tasksIn = (...ids) => ids.map((categoryId) => ({ categoryId }));

test("doneCategoryIds collects every Counts as Done category", () => {
  assert.deepEqual([...doneCategoryIds([todo, done, logbook])], ["done", "logbook"]);
  assert.equal(doneCategoryIds([todo, review]).size, 0);
});

test("without an extra done category every category keeps its own row", () => {
  const rows = statusRows([todo, review, done], tasksIn("todo", "todo", "done"));
  assert.deepEqual(
    rows.map((row) => [row.category.id, row.count]),
    [["todo", 2], ["review", 0], ["done", 1]],
  );
});

test("done categories merge into one row at the built-in Done place", () => {
  const rows = statusRows([todo, logbook, done], tasksIn("todo", "done", "done", "logbook", "logbook", "logbook"));
  assert.deepEqual(
    rows.map((row) => [row.category.id, row.count]),
    [["todo", 1], ["done", 5]],
  );
  assert.equal(rows[1].category.name, "Done");
  assert.equal(rows[1].category.color, "green");
});

test("the merged row uses the renamed Done column", () => {
  const renamed = { ...done, name: "Finished" };
  const rows = statusRows([todo, renamed, logbook], tasksIn("logbook"));
  assert.equal(rows.length, 2);
  assert.equal(rows[1].category.name, "Finished");
  assert.equal(rows[1].count, 1);
});

test("empty categories still get a row", () => {
  const rows = statusRows([todo, review, done, logbook], []);
  assert.deepEqual(
    rows.map((row) => [row.category.id, row.count]),
    [["todo", 0], ["review", 0], ["done", 0]],
  );
});
