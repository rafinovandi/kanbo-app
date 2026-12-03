import assert from "node:assert/strict";
import test from "node:test";

import { patchBoardTasks, toTime } from "./board-realtime.ts";

const T0 = "2026-12-01T10:00:00.000000+00:00";
const T1 = "2026-12-01 10:00:01.000000+00";
const T2 = "2026-12-01T10:00:02.000000+00:00";

const task = (id, categoryId, extra = {}) => ({
  id,
  categoryId,
  title: `Task ${id}`,
  priority: "medium",
  dueDate: null,
  position: 1,
  createdBy: null,
  assignees: [],
  updatedAt: T0,
  assigneesUpdatedAt: T0,
  checklistDone: 0,
  checklistTotal: 0,
  ...extra,
});

const board = (tasks) => ({ project: { id: "p" }, categories: [], tasks });

const row = (t, extra = {}) => ({
  id: t.id,
  category_id: t.categoryId,
  title: t.title,
  priority: t.priority,
  due_date: t.dueDate,
  position: t.position,
  updated_at: T1,
  assignees_updated_at: T0,
  checklist_done: t.checklistDone,
  checklist_total: t.checklistTotal,
  ...extra,
});

test("toTime reads PostgREST and Realtime timestamps alike", () => {
  assert.equal(
    toTime("2026-12-01T10:00:00.123456+00:00"),
    toTime("2026-12-01 10:00:00.123456+00"),
  );
  assert.equal(
    toTime("2026-12-01T10:00:00.123456"),
    toTime("2026-12-01T10:00:00.123Z"),
  );
});

test("a move from someone else is patched in and flags the side queries", () => {
  const a = task("a", "todo");
  const data = board([a, task("b", "todo")]);
  const result = patchBoardTasks(data, [
    row(a, { category_id: "progress", position: 3 }),
  ]);
  assert.equal(result.refetch, false);
  assert.equal(result.categoryChanged, true);
  assert.equal(result.data.tasks[0].categoryId, "progress");
  assert.equal(result.data.tasks[0].position, 3);
  assert.equal(result.data.tasks[0].updatedAt, T1);
  assert.equal(result.data.tasks[1], data.tasks[1]);
});

test("an update older than the cached task is skipped", () => {
  const a = task("a", "todo", { updatedAt: T2 });
  const data = board([a]);
  const result = patchBoardTasks(data, [
    row(a, { category_id: "progress", updated_at: T1 }),
  ]);
  assert.equal(result.refetch, false);
  assert.equal(result.data, data);
});

test("an echo that matches the cache keeps the same board object", () => {
  const a = task("a", "todo");
  const data = board([a]);
  const result = patchBoardTasks(data, [row(a)]);
  assert.equal(result.data, data);
  assert.equal(result.categoryChanged, false);
  assert.equal(result.dueChanged, false);
});

test("changed assignees, an unknown task or a bad timestamp ask for a refetch", () => {
  const a = task("a", "todo");
  const data = board([a]);
  assert.equal(
    patchBoardTasks(data, [row(a, { assignees_updated_at: T1 })]).refetch,
    true,
  );
  assert.equal(patchBoardTasks(data, [row(task("x", "todo"))]).refetch, true);
  assert.equal(
    patchBoardTasks(data, [row(a, { updated_at: "soon" })]).refetch,
    true,
  );
});

test("a due date or title change flags the due notifications only", () => {
  const a = task("a", "todo");
  const result = patchBoardTasks(board([a]), [
    row(a, { due_date: "2026-12-05" }),
  ]);
  assert.equal(result.dueChanged, true);
  assert.equal(result.categoryChanged, false);
  assert.equal(result.data.tasks[0].dueDate, "2026-12-05");
});

test("no cached board means nothing to patch", () => {
  assert.equal(patchBoardTasks(undefined, []), null);
});

test("a ticked checklist item updates the card counts without a refetch", () => {
  const a = task("a", "todo", { checklistTotal: 3 });
  const result = patchBoardTasks(board([a]), [row(a, { checklist_done: 2 })]);
  assert.equal(result.refetch, false);
  assert.equal(result.data.tasks[0].checklistDone, 2);
  assert.equal(result.data.tasks[0].checklistTotal, 3);
  assert.equal(result.categoryChanged, false);
});
