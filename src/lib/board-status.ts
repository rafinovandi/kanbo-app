import type { BoardCategory, BoardTask } from "@/types/board";

export type StatusRow = { category: BoardCategory; count: number };

export function doneCategoryIds(categories: BoardCategory[]): Set<string> {
  return new Set(categories.filter((category) => category.countsAsDone).map((category) => category.id));
}

// One row per category for "Tasks by status". Every Counts as Done category is merged into one row
// that takes the built-in Done column's name, color and place.
export function statusRows(categories: BoardCategory[], tasks: Pick<BoardTask, "categoryId">[]): StatusRow[] {
  const counts = new Map<string, number>();
  for (const task of tasks) counts.set(task.categoryId, (counts.get(task.categoryId) ?? 0) + 1);

  const done = categories.filter((category) => category.countsAsDone);
  const anchor = done.find((category) => category.key === "done") ?? done[0];

  return categories.flatMap((category) => {
    if (!category.countsAsDone) return [{ category, count: counts.get(category.id) ?? 0 }];
    if (category !== anchor) return [];
    return [{ category, count: done.reduce((sum, item) => sum + (counts.get(item.id) ?? 0), 0) }];
  });
}
