"use client";

import {
  useState,
  useSyncExternalStore,
  ViewTransition,
  type ReactNode,
} from "react";

import { useSidebar } from "@/components/ui/sidebar";
import { SIDEBAR_TRANSITION_TYPE } from "@/constants/sidebar-constant";

const subscribe = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};
const isVisible = () => document.visibilityState === "visible";

// A view transition cannot start while the tab is hidden (the browser aborts it with "Document
// hidden"). The leaving page's props decide its exit animation, so they must already be "none"
// when the tab goes hidden, hence the visibilitychange subscription. A view transition also snapshots
// the whole document, which makes the open mobile sidebar blink, so there is none while it is open.
// From the sidebar a page fades in only when it was just created: `shown` lives in the page instance,
// so it survives Next hiding the page (Activity) and resets when the page is evicted or reloaded.
export default function PageTransition({ children }: { children: ReactNode }) {
  const visible = useSyncExternalStore(subscribe, isVisible, () => true);
  const { openMobile } = useSidebar();
  const [shown, setShown] = useState(false);
  const animate = visible && !openMobile;
  const enter = animate
    ? {
        [SIDEBAR_TRANSITION_TYPE]: shown ? "none" : "page-enter-first",
        default: "page-enter",
      }
    : "none";
  const exit = animate
    ? { [SIDEBAR_TRANSITION_TYPE]: "none", default: "page-exit" }
    : "none";

  return (
    <ViewTransition default="none" enter={enter} exit={exit}>
      <div ref={() => setShown(true)} className="flex min-w-0 flex-1 flex-col">
        {children}
      </div>
    </ViewTransition>
  );
}
