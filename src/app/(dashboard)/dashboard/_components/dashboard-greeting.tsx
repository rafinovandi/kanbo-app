"use client";

import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { formatLongDate, getFirstName } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

// Reads the profile the sidebar already loaded into the auth store, so reopening the dashboard shows it at once;
// the skeleton only shows until that first load (the store is empty on the server).
export default function DashboardGreeting({
  children,
}: {
  children: ReactNode;
}) {
  const profile = useAuthStore((state) => state.profile);
  if (!profile.id) return <DashboardGreetingSkeleton />;

  const today = formatLongDate(new Date(), profile.timezone);

  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">
        Hello, {getFirstName(profile.name)}
      </h1>
      <p className="text-sm text-muted-foreground">
        {today} · {children}
      </p>
    </div>
  );
}

export function DashboardGreetingSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-72 max-w-full" />
    </div>
  );
}
