import { Kanban } from "iconsax-react";
import { Suspense } from "react";

import PageTransition from "@/components/common/page-transition";

import PageHeader from "../../_components/page-header";
import BoardGate from "./_components/board-gate";

export const metadata = {
  title: "Board | Kanbo",
};

// PageTransition sits outside the dynamic gate, so the page keeps one instance across visits (like Dashboard).
export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <PageTransition>
      <PageHeader title="Board" icon={Kanban} />
      <div className="flex flex-col gap-5 p-4 sm:p-7">
        <Suspense fallback={null}>
          <BoardGate params={params} />
        </Suspense>
      </div>
    </PageTransition>
  );
}
