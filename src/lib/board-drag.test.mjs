import assert from "node:assert/strict";
import test from "node:test";

import { columnAt, dropSlot, findColumnId } from "./board-drag.ts";

// Two columns side by side; cards are 100px tall with a 10px gap.
const columns = {
  todo: [{ id: "a" }, { id: "b" }],
  doing: [{ id: "c" }],
  empty: [],
};
const boxes = {
  todo: { left: 0, right: 100, top: 0, height: 400 },
  doing: { left: 110, right: 210, top: 0, height: 400 },
  empty: { left: 220, right: 320, top: 0, height: 80 },
  a: { left: 0, right: 100, top: 0, height: 100 },
  b: { left: 0, right: 100, top: 110, height: 100 },
  c: { left: 110, right: 210, top: 0, height: 100 },
};
const boxOf = (id) => boxes[id];

test("findColumnId finds the column of a card or a column", () => {
  assert.equal(findColumnId(columns, "c"), "doing");
  assert.equal(findColumnId(columns, "todo"), "todo");
  assert.equal(findColumnId(columns, "missing"), undefined);
});

test("columnAt reads the column under the pointer", () => {
  assert.equal(columnAt(columns, 150, boxOf), "doing");
  assert.equal(columnAt(columns, 105, boxOf), undefined);
});

test("dropSlot puts a card above the card whose top half the pointer is on", () => {
  assert.deepEqual(dropSlot(columns, "a", { x: 150, y: 20 }, boxOf), {
    column: "doing",
    index: 0,
  });
  assert.deepEqual(dropSlot(columns, "a", { x: 150, y: 80 }, boxOf), {
    column: "doing",
    index: 1,
  });
});

test("dropSlot reorders within a column, leaving the dragged card out", () => {
  assert.deepEqual(dropSlot(columns, "a", { x: 50, y: 180 }, boxOf), {
    column: "todo",
    index: 1,
  });
  assert.deepEqual(dropSlot(columns, "b", { x: 50, y: 20 }, boxOf), {
    column: "todo",
    index: 0,
  });
});

test("dropSlot takes an empty column, and nothing between columns", () => {
  assert.deepEqual(dropSlot(columns, "a", { x: 250, y: 300 }, boxOf), {
    column: "empty",
    index: 0,
  });
  assert.equal(dropSlot(columns, "a", { x: 105, y: 20 }, boxOf), null);
});
