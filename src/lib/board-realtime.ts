import type { BoardData, BoardTask } from "@/types/board";

// A tasks row as Supabase Realtime sends it (snake_case, no assignees).
export type TaskRow = {
  id: string;
  category_id: string;
  title: string;
  priority: BoardTask["priority"];
  due_date: string | null;
  position: number;
  updated_at: string;
  assignees_updated_at: string;
  checklist_done: number;
  checklist_total: number;
};

export type BoardPatch = {
  data: BoardData;
  refetch: boolean;
  categoryChanged: boolean;
  dueChanged: boolean;
};

// PostgREST and Realtime format timestamps differently, so they are compared as milliseconds.
export function toTime(value: string): number {
  const iso = value.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00");
  return Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(iso) ? iso : `${iso}Z`);
}

// Applies realtime task updates to the cached board. Asks for a refetch when a row cannot be applied
// (unknown task, unreadable time, or changed assignees, which the row does not carry). An update older
// than the cached task is skipped, so a late echo of an earlier move cannot undo a newer one.
export function patchBoardTasks(
  data: BoardData | null | undefined,
  rows: TaskRow[],
): BoardPatch | null {
  if (!data) return null;
  const result: BoardPatch = {
    data,
    refetch: false,
    categoryChanged: false,
    dueChanged: false,
  };
  const tasks = new Map(data.tasks.map((task) => [task.id, task]));

  for (const row of rows) {
    const cached = tasks.get(row.id);
    const rowTime = toTime(row.updated_at);
    const cachedTime = cached ? toTime(cached.updatedAt) : NaN;
    if (!cached || Number.isNaN(rowTime) || Number.isNaN(cachedTime))
      return { ...result, refetch: true };
    if (rowTime < cachedTime) continue;

    const assigneesTime = toTime(row.assignees_updated_at);
    if (
      Number.isNaN(assigneesTime) ||
      assigneesTime > toTime(cached.assigneesUpdatedAt)
    )
      return { ...result, refetch: true };

    const categoryChanged = cached.categoryId !== row.category_id;
    const dueChanged =
      cached.dueDate !== row.due_date || cached.title !== row.title;
    if (
      !categoryChanged &&
      !dueChanged &&
      cached.position === row.position &&
      cached.priority === row.priority &&
      cached.checklistDone === row.checklist_done &&
      cached.checklistTotal === row.checklist_total
    )
      continue;

    tasks.set(row.id, {
      ...cached,
      categoryId: row.category_id,
      title: row.title,
      priority: row.priority,
      dueDate: row.due_date,
      position: row.position,
      checklistDone: row.checklist_done,
      checklistTotal: row.checklist_total,
      updatedAt: row.updated_at,
    });
    result.categoryChanged ||= categoryChanged;
    result.dueChanged ||= dueChanged;
  }

  const changed = data.tasks.some((task) => tasks.get(task.id) !== task);
  return changed
    ? {
        ...result,
        data: {
          ...data,
          tasks: data.tasks.map((task) => tasks.get(task.id) ?? task),
        },
      }
    : result;
}
