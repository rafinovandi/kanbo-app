import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { boardKey } from "@/hooks/use-board";
import { DASHBOARD_STATS_KEY } from "@/hooks/use-dashboard-stats";
import { DUE_NOTIFICATIONS_KEY } from "@/hooks/use-due-notifications";
import { PROJECTS_OVERVIEW_KEY } from "@/hooks/use-projects-overview";
import type { BoardData } from "@/types/board";

type Result = { status: "success" } | { status: "error"; message: string };

type Variables = {
  update: (data: BoardData) => BoardData;
  run: () => Promise<Result>;
};

export const boardMutationKey = (projectId: string) => [
  "board-mutation",
  projectId,
];

// Optimistic write on a project's board: shows `update` in the cached board right away, runs the server action,
// and puts the board back with a toast when it fails. Returns whether the save worked.
// Saves can overlap (quick successive moves), so a refetch started before the latest save would bring back an
// older board: in-flight refetches are cancelled, realtime waits (see use-board-realtime), and only the last
// save to settle refetches.
export default function useBoardMutation(projectId: string) {
  const queryClient = useQueryClient();
  const mutationKey = boardMutationKey(projectId);

  const { mutateAsync } = useMutation({
    mutationKey,
    mutationFn: async ({ update, run }: Variables) => {
      await queryClient.cancelQueries({ queryKey: boardKey(projectId) });
      const snapshot = queryClient.getQueriesData<BoardData | null>({
        queryKey: boardKey(projectId),
      });
      queryClient.setQueriesData<BoardData | null>(
        { queryKey: boardKey(projectId) },
        (old) => old && update(old),
      );

      const result = await run();
      if (result.status === "error") {
        if (queryClient.isMutating({ mutationKey }) === 1)
          snapshot.forEach(([key, data]) =>
            queryClient.setQueryData(key, data),
          );
        toast.error(result.message);
        return false;
      }
      return true;
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey }) !== 1) return;
      queryClient.invalidateQueries({ queryKey: boardKey(projectId) });
      queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY });
      queryClient.invalidateQueries({ queryKey: PROJECTS_OVERVIEW_KEY });
      queryClient.invalidateQueries({ queryKey: DUE_NOTIFICATIONS_KEY });
    },
  });

  return (update: Variables["update"], run: Variables["run"]) =>
    mutateAsync({ update, run });
}
