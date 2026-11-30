import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { boardKey } from "@/hooks/use-board";
import { boardMutationKey } from "@/hooks/use-board-mutation";
import { DASHBOARD_STATS_KEY } from "@/hooks/use-dashboard-stats";
import { DUE_NOTIFICATIONS_KEY } from "@/hooks/use-due-notifications";
import { PROJECTS_OVERVIEW_KEY } from "@/hooks/use-projects-overview";
import { patchBoardTasks, type TaskRow } from "@/lib/board-realtime";
import { createClient } from "@/lib/supabase/client";
import type { BoardData } from "@/types/board";

const DEBOUNCE_MS = 300;

// Keeps a project's board in step with other people's changes (Supabase realtime on tasks and columns;
// assignee changes arrive as task updates). A burst of events is handled once: task updates are patched into
// the cached board without a query, anything else becomes one refetch. While a board save is running events
// are skipped, since the save refetches once it settles.
export default function useBoardRealtime(projectId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = createClient();
    const fullBoardKey = [...boardKey(projectId), ""];
    const rows = new Map<string, TaskRow>();
    let refetchAll = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const invalidate = (keys: readonly (readonly unknown[])[]) =>
      keys.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));

    const flush = () => {
      const pending = [...rows.values()];
      const all = refetchAll;
      rows.clear();
      refetchAll = false;
      if (
        queryClient.isMutating({ mutationKey: boardMutationKey(projectId) }) > 0
      )
        return;

      const patch =
        all || queryClient.isFetching({ queryKey: boardKey(projectId) }) > 0
          ? null
          : patchBoardTasks(
              queryClient.getQueryData<BoardData | null>(fullBoardKey),
              pending,
            );
      if (!patch || patch.refetch) {
        invalidate([
          boardKey(projectId),
          DASHBOARD_STATS_KEY,
          PROJECTS_OVERVIEW_KEY,
          DUE_NOTIFICATIONS_KEY,
        ]);
        return;
      }

      if (patch.data !== queryClient.getQueryData(fullBoardKey)) {
        queryClient.setQueryData(fullBoardKey, patch.data);
        queryClient.invalidateQueries({
          queryKey: boardKey(projectId),
          predicate: (query) => query.queryKey[2] !== "",
        });
      }
      if (patch.categoryChanged)
        invalidate([
          DASHBOARD_STATS_KEY,
          PROJECTS_OVERVIEW_KEY,
          DUE_NOTIFICATIONS_KEY,
        ]);
      else if (patch.dueChanged) invalidate([DUE_NOTIFICATIONS_KEY]);
    };

    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(flush, DEBOUNCE_MS);
    };

    const onTaskChange = (payload: RealtimePostgresChangesPayload<TaskRow>) => {
      if (payload.eventType === "UPDATE") rows.set(payload.new.id, payload.new);
      else refetchAll = true;
      schedule();
    };

    const channel = supabase
      .channel(`board-${projectId}`)
      .on<TaskRow>(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tasks",
          filter: `project_id=eq.${projectId}`,
        },
        onTaskChange,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "categories",
          filter: `project_id=eq.${projectId}`,
        },
        () => {
          refetchAll = true;
          schedule();
        },
      )
      .subscribe();

    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [projectId, queryClient]);
}
