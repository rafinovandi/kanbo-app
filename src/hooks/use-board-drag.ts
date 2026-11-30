import {
  Accessibility,
  defaultPreset,
  Feedback,
  PointerActivationConstraints,
} from "@dnd-kit/dom";
import { move } from "@dnd-kit/helpers";
import {
  KeyboardSensor,
  PointerSensor,
  type DragDropManager,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/react";
import { useMemo, useState } from "react";

import useDragGhost from "@/hooks/use-drag-ghost";
import { moveTaskInColumns } from "@/lib/board";
import { columnAt, dropSlot, findColumnId, type BoxOf } from "@/lib/board-drag";
import type { BoardCategory, BoardColumns, BoardTask } from "@/types/board";

const SLIDE_EASING = "cubic-bezier(0.25, 1, 0.5, 1)";

const sensors = [
  PointerSensor.configure({
    activationConstraints: (event) =>
      event.pointerType === "touch"
        ? [new PointerActivationConstraints.Delay({ value: 250, tolerance: 8 })]
        : [new PointerActivationConstraints.Distance({ value: 8 })],
  }),
  KeyboardSensor,
];

const boxesOf =
  (manager: DragDropManager): BoxOf =>
  (id) =>
    manager.registry.droppables.get(id)?.element?.getBoundingClientRect();

const isKeyboardDrag = (event: DragMoveEvent | DragOverEvent) =>
  event.operation.activatorEvent instanceof KeyboardEvent;

// Drag and drop for the board (@dnd-kit/react): cards across and within columns, columns sideways. While something is
// dragged the arrangement lives in state (valid only for the data it was made from) and the sortables animate from their
// old spot to the new one; a drop hands the result to `onMoveTask` / `onReorderColumns`. Spread `dndProps` on the
// DragDropProvider and render `columns` in `orderedCategories`.
export default function useBoardDrag({
  categories,
  tasks,
  serverColumns,
  onMoveTask,
  onReorderColumns,
}: {
  categories: BoardCategory[];
  tasks: BoardTask[];
  serverColumns: BoardColumns;
  onMoveTask: (taskId: string, categoryId: string, position: number) => void;
  onReorderColumns: (order: string[]) => void;
}) {
  const [drag, setDrag] = useState<{
    base: BoardColumns;
    columns: BoardColumns;
    taskId?: string;
  } | null>(null);
  const [columnDrag, setColumnDrag] = useState<{
    base: BoardCategory[];
    order: BoardCategory[];
  } | null>(null);

  const columns =
    drag && drag.base === serverColumns ? drag.columns : serverColumns;
  const orderedCategories =
    columnDrag && columnDrag.base === categories
      ? columnDrag.order
      : categories;
  const leaveGhost = useDragGhost(
    drag?.taskId && drag.base === serverColumns
      ? (findColumnId(drag.columns, drag.taskId) ?? null)
      : null,
  );

  const updateDrag = (update: (columns: BoardColumns) => BoardColumns) =>
    setDrag((current) => {
      if (!current || current.base !== serverColumns) return current;
      const next = update(current.columns);
      return next === current.columns ? current : { ...current, columns: next };
    });

  const onDragStart = ({ operation: { source } }: DragStartEvent) => {
    if (source?.type === "column")
      setColumnDrag({ base: categories, order: categories });
    else if (source)
      setDrag({
        base: serverColumns,
        columns: serverColumns,
        taskId: String(source.id),
      });
  };

  const onDragOver = (event: DragOverEvent) => {
    const type = event.operation.source?.type;
    if (type === "column")
      setColumnDrag((current) =>
        current && current.base === categories
          ? { base: current.base, order: move(current.order, event) }
          : current,
      );
    else if (type === "item" && isKeyboardDrag(event))
      updateDrag((current) => move(current, event));
  };

  // Pointer drags place the card from the pointer on every move (see dropSlot).
  const onDragMove = (event: DragMoveEvent, manager: DragDropManager) => {
    const { source, position } = event.operation;
    if (source?.type !== "item" || isKeyboardDrag(event)) return;
    const taskId = String(source.id);
    const pointer = event.to ?? position.current;
    const boxOf = boxesOf(manager);
    const to = columnAt(columns, pointer.x, boxOf);
    if (to && to !== findColumnId(columns, taskId)) leaveGhost();
    updateDrag((current) => {
      const slot = dropSlot(current, taskId, pointer, boxOf);
      if (!slot || current[slot.column][slot.index]?.id === taskId)
        return current;
      return (
        moveTaskInColumns(current, taskId, slot.column, slot.index)?.columns ??
        current
      );
    });
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { source } = event.operation;
    if (event.canceled || !source) {
      setDrag(null);
      setColumnDrag(null);
      return;
    }

    if (source.type === "column") {
      const order = orderedCategories.map((category) => category.id);
      setColumnDrag(null);
      if (order.some((id, index) => id !== categories[index]?.id))
        onReorderColumns(order);
      return;
    }

    const taskId = String(source.id);
    const to = findColumnId(columns, taskId);
    const from = findColumnId(serverColumns, taskId);
    const toIndex = to
      ? columns[to].findIndex((task) => task.id === taskId)
      : -1;
    const moved = to
      ? moveTaskInColumns(serverColumns, taskId, to, toIndex)
      : null;
    const originalIndex = from
      ? serverColumns[from].findIndex((task) => task.id === taskId)
      : -1;
    if (!to || !moved || (from === to && originalIndex === toIndex))
      return setDrag(null);

    setDrag({ base: serverColumns, columns: moved.columns });
    onMoveTask(taskId, to, moved.position);
  };

  // Kept stable across the re-renders a drag causes, so the provider doesn't reconfigure plugins mid-drag.
  const plugins = useMemo(() => {
    const labelOf = (id: string | number) => {
      const key = String(id);
      const category = categories.find((item) => item.id === key);
      if (category) return `${category.name} column`;
      const task = tasks.find((item) => item.id === key);
      return task ? `Task ${task.title}` : "Item";
    };
    const accessibility = Accessibility.configure({
      announcements: {
        dragstart: ({ operation: { source } }: DragStartEvent) =>
          source ? `Picked up ${labelOf(source.id)}.` : undefined,
        dragover: ({ operation: { source, target } }: DragOverEvent) => {
          if (!source) return;
          return target && target.id !== source.id
            ? `${labelOf(source.id)} is over ${labelOf(target.id)}.`
            : undefined;
        },
        dragend: ({
          operation: { source, target },
          canceled,
        }: DragEndEvent) => {
          if (!source) return;
          if (canceled) return `Moving ${labelOf(source.id)} was cancelled.`;
          return target
            ? `${labelOf(source.id)} was dropped over ${labelOf(target.id)}.`
            : `${labelOf(source.id)} was dropped.`;
        },
      },
    });
    return [
      ...defaultPreset.plugins,
      accessibility,
      // On release the card glides from the pointer into its slot, with the same timing as the cards sliding aside.
      Feedback.configure({
        dropAnimation: {
          duration:
            typeof window !== "undefined" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
              ? 0
              : 250,
          easing: SLIDE_EASING,
        },
      }),
    ];
  }, [categories, tasks]);

  return {
    columns,
    orderedCategories,
    isColumnDragging: columnDrag !== null,
    dndProps: {
      sensors,
      plugins,
      onDragStart,
      onDragOver,
      onDragMove,
      onDragEnd,
    },
  };
}
