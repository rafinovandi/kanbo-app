"use client";

import { DragDropProvider } from "@dnd-kit/react";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { toast } from "sonner";

import { reorderCategoriesAction } from "@/actions/category-action";
import { deleteTaskAction, moveTaskAction } from "@/actions/task-action";
import { boardKey } from "@/hooks/use-board";
import useBoardDrag from "@/hooks/use-board-drag";
import { DASHBOARD_STATS_KEY } from "@/hooks/use-dashboard-stats";
import useBoardMutation from "@/hooks/use-board-mutation";
import { PROJECTS_OVERVIEW_KEY } from "@/hooks/use-projects-overview";
import { cn } from "@/lib/utils";
import {
  applyBoardView,
  countActiveFilters,
  groupTasksByCategory,
  moveTaskInColumns,
} from "@/lib/board";
import { findColumnId } from "@/lib/board-drag";
import type {
  BoardCategory,
  BoardData,
  BoardTask,
  BoardView,
} from "@/types/board";

import BoardColumn from "./board-column";
import BoardOverview from "./board-overview";

// The columns of the board. Drag and drop lives in useBoardDrag; moves and column order save optimistically and roll
// back on error.
export default function BoardColumns({
  project,
  categories,
  tasks,
  canDrag,
  isAdmin,
  view,
  meId,
  today,
}: {
  project: BoardData["project"];
  categories: BoardCategory[];
  tasks: BoardTask[];
  canDrag: boolean;
  isAdmin: boolean;
  view: BoardView;
  meId: string;
  today: string;
}) {
  const queryClient = useQueryClient();
  const projectId = project.id;
  const mutateBoard = useBoardMutation(projectId);
  const serverColumns = useMemo(() => {
    const doneIds = new Set(
      categories
        .filter((category) => category.key === "done")
        .map((category) => category.id),
    );
    return groupTasksByCategory(
      categories,
      applyBoardView(tasks, view, { meId, today, doneIds }),
    );
  }, [categories, tasks, view, meId, today]);
  const filtered = countActiveFilters(view) > 0;

  const refreshStats = () => {
    queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY });
    queryClient.invalidateQueries({ queryKey: PROJECTS_OVERVIEW_KEY });
  };

  const persistMove = (taskId: string, categoryId: string, position: number) =>
    mutateBoard(
      (data) => ({
        ...data,
        tasks: data.tasks.map((task) =>
          task.id === taskId ? { ...task, categoryId, position } : task,
        ),
      }),
      () => moveTaskAction(taskId, categoryId, position),
    );

  const persistColumnOrder = (order: string[]) =>
    mutateBoard(
      (data) => ({
        ...data,
        categories: order
          .map((id) => data.categories.find((c) => c.id === id))
          .filter((c) => !!c),
      }),
      () => reorderCategoriesAction(projectId, order),
    );

  const { columns, orderedCategories, isColumnDragging, dndProps } =
    useBoardDrag({
      categories,
      tasks,
      serverColumns,
      onMoveTask: persistMove,
      onReorderColumns: persistColumnOrder,
    });

  const moveToCategory = (taskId: string, categoryId: string) => {
    const from = findColumnId(serverColumns, taskId);
    const moved = moveTaskInColumns(
      serverColumns,
      taskId,
      categoryId,
      serverColumns[categoryId]?.length ?? 0,
    );
    if (from !== categoryId && moved)
      persistMove(taskId, categoryId, moved.position);
  };

  const deleteTask = async (taskId: string) => {
    const result = await deleteTaskAction(taskId);
    if (result.status === "error") {
      toast.error(result.message);
      return false;
    }
    toast.success("Task deleted");
    queryClient.invalidateQueries({ queryKey: boardKey(projectId) });
    refreshStats();
    return true;
  };

  return (
    <DragDropProvider {...dndProps}>
      <div
        role="region"
        aria-label="Board columns"
        tabIndex={0}
        className={cn(
          "-mr-4 flex items-start gap-4 overflow-x-auto overflow-y-hidden overscroll-x-contain pr-4 pb-3 sm:-mr-7 sm:pr-7",
          !isColumnDragging &&
            "pointer-coarse:snap-x pointer-coarse:snap-proximity",
        )}
      >
        {orderedCategories.map((category, index) => (
          <BoardColumn
            key={category.id}
            index={index}
            project={project}
            category={category}
            categories={categories}
            tasks={columns[category.id] ?? []}
            canDrag={canDrag}
            isAdmin={isAdmin}
            filtered={filtered}
            onMove={moveToCategory}
            onDelete={deleteTask}
          />
        ))}
        <BoardOverview projectId={projectId} />
      </div>
    </DragDropProvider>
  );
}
