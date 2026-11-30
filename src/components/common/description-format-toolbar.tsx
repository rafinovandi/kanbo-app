"use client";

import { TextBold, TextItalic } from "iconsax-react";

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

// The small bar above selected description text: bold, italic and strikethrough. It never takes focus away from the
// textarea, so the selection stays. Each pressed format fades its fill in, and pressed neighbours join into one shape.
export default function DescriptionFormatToolbar({
  top,
  left,
  active,
  onFormat,
}: {
  top: number;
  left: number;
  active: Record<InlineMarker, boolean>;
  onFormat: (marker: InlineMarker) => void;
}) {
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
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute -inset-px rounded-lg bg-secondary transition-[opacity,scale,border-radius] duration-200 ease-out motion-reduce:transition-none",
                on ? "scale-100 opacity-100" : "scale-90 opacity-0",
                on && prev && active[prev[0]] && "rounded-l-none",
                on && next && active[next[0]] && "rounded-r-none",
              )}
            />
            <span className="relative flex">{icon}</span>
          </Button>
        );
      })}
    </div>
  );
}
