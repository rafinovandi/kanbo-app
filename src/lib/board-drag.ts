import type { BoardColumns } from "@/types/board";

export type Box = { left: number; right: number; top: number; height: number };
// The on-screen box of a column or card by id (its element's getBoundingClientRect), if it is rendered.
export type BoxOf = (id: string) => Box | undefined;

// The column a task or column id belongs to.
export const findColumnId = (columns: BoardColumns, id: string) =>
  id in columns
    ? id
    : Object.keys(columns).find((columnId) =>
        columns[columnId].some((task) => task.id === id),
      );

// The column under a horizontal pointer position.
export const columnAt = (columns: BoardColumns, x: number, boxOf: BoxOf) =>
  Object.keys(columns).find((columnId) => {
    const box = boxOf(columnId);
    return !!box && x >= box.left && x <= box.right;
  });

// Where a dragged card goes: the column under the pointer, after every other card whose center is above the pointer.
// Taken from the pointer and the elements' boxes, not from dnd-kit's drop target (it stays the dragged card itself) or
// its cached shapes (they drop out mid-drag). Passing a neighbour slides it away from the pointer, so recomputing this
// on every move never flickers. Null when the pointer is over no column or a box is missing.
export function dropSlot(
  columns: BoardColumns,
  taskId: string,
  pointer: { x: number; y: number },
  boxOf: BoxOf,
): { column: string; index: number } | null {
  const column = columnAt(columns, pointer.x, boxOf);
  if (!column) return null;
  let index = 0;
  for (const task of columns[column]) {
    if (task.id === taskId) continue;
    const box = boxOf(task.id);
    if (!box) return null;
    if (box.top + box.height / 2 < pointer.y) index++;
  }
  return { column, index };
}
