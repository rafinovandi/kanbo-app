"use client";

import { TextBold, TextItalic, TickSquare } from "iconsax-react";

import StrikethroughIcon from "@/components/common/strikethrough-icon";
import { Button } from "@/components/ui/button";
import type { InlineMarker } from "@/lib/task-description";
import { cn } from "@/lib/utils";

const FORMATS: [InlineMarker, string, React.ReactNode][] = [
  [
    "**",
    "Bold",
    <TextBold
      key="bold"
      size={16}
      variant="Linear"
      color="currentColor"
      aria-hidden
    />,
  ],
  [
    "*",
    "Italic",
    <TextItalic
      key="italic"
      size={16}
      variant="Linear"
      color="currentColor"
      aria-hidden
    />,
  ],
  ["~~", "Strikethrough", <StrikethroughIcon key="strike" size={16} />],
];

// The small bar above selected description text: bold, italic, strikethrough and, after a divider, checklist. It never
// takes focus away from the editor, so the selection stays. Each pressed format fades its fill in, and pressed
// neighbours join into one shape.
export default function DescriptionFormatToolbar({
  top,
  left,
  active,
  onFormat,
  checklist,
  onChecklist,
}: {
  top: number;
  left: number;
  active: Record<InlineMarker, boolean>;
  onFormat: (marker: InlineMarker) => void;
  checklist: boolean;
  onChecklist: () => void;
}) {
  const fill = (on: boolean, joinLeft = false, joinRight = false) => (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute -inset-px rounded-lg bg-secondary transition-[opacity,scale,border-radius] duration-200 ease-out motion-reduce:transition-none",
        on ? "scale-100 opacity-100" : "scale-90 opacity-0",
        on && joinLeft && "rounded-l-none",
        on && joinRight && "rounded-r-none",
      )}
    />
  );

  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      style={{ top, left }}
      className="absolute z-10 flex -translate-x-1/2 rounded-lg border border-border bg-popover p-1 shadow-md"
    >
      {FORMATS.map(([marker, label, icon], index) => {
        const on = active[marker];
        const prev = FORMATS[index - 1];
        const next = FORMATS[index + 1];
        return (
          <Button
            key={marker}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            aria-pressed={on}
            className="relative"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onFormat(marker)}
          >
            {fill(on, !!prev && active[prev[0]], !!next && active[next[0]])}
            <span className="relative flex">{icon}</span>
          </Button>
        );
      })}
      <span aria-hidden className="mx-1 w-px self-stretch bg-border" />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Checklist"
        aria-pressed={checklist}
        className="relative"
        onMouseDown={(event) => event.preventDefault()}
        onClick={onChecklist}
      >
        {fill(checklist)}
        <span className="relative flex">
          <TickSquare
            size={16}
            variant="Linear"
            color="currentColor"
            aria-hidden
          />
        </span>
      </Button>
    </div>
  );
}
