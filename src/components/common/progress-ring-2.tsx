"use client";

import { useState } from "react";
import {
  Label,
  Pie,
  PieChart,
  Sector,
  type PieSectorShapeProps,
  type SectorProps,
} from "recharts";

import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import usePlayOnce from "@/hooks/use-play-once";
import { cn } from "@/lib/utils";

const TRACK = [{ name: "track", value: 1, fill: "var(--kb-gray-tint)" }];

export type RingSegment = {
  key: string;
  label: string;
  value: number;
  color: string;
};

const polar = (cx: number, cy: number, r: number, angle: number) => {
  const rad = (-angle * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
};

// A stroked arc with round caps instead of a filled sector, so the ends stay round at any sweep,
// including the start of the animation (a sector's cornerRadius is clamped to its size). `dim` fades it out.
function RoundedArc({
  cx = 0,
  cy = 0,
  innerRadius = 0,
  outerRadius = 0,
  startAngle = 0,
  endAngle = 0,
  fill,
  dim,
}: SectorProps & { dim?: boolean }) {
  const width = outerRadius - innerRadius;
  const radius = innerRadius + width / 2;
  const cap = ((width / 2 / radius) * 180) / Math.PI;
  const sweep = startAngle - endAngle;
  const from = sweep > 2 * cap ? startAngle - cap : startAngle - sweep / 2;
  const to = sweep > 2 * cap ? endAngle + cap : from;
  const a = polar(cx, cy, radius, from);
  const b = polar(cx, cy, radius, to);
  const d =
    from === to
      ? `M ${a.x} ${a.y} L ${a.x} ${a.y}`
      : `M ${a.x} ${a.y} A ${radius} ${radius} 0 ${from - to > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;

  return (
    <path
      d={d}
      fill="none"
      stroke={fill}
      strokeWidth={width}
      strokeLinecap="round"
      className={cn("transition-opacity", dim && "opacity-40")}
    />
  );
}

// Donut split per category over a thin grey track (the same sizes as the Board's ProgressRing), with the total in the
// middle and the category list on the right.
// Colors are CSS variables (e.g. "var(--kb-blue)"). Hovering an arc or a category keeps that one at full strength and
// fades the others, in both the ring and the list, and hides the track.
export default function ProgressRing2({
  segments,
  total,
  totalLabel,
  gap = 3,
}: {
  segments: RingSegment[];
  total: number;
  totalLabel: string;
  gap?: number;
}) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const { active, markPlayed } = usePlayOnce();
  const dim = (key: string) => activeKey !== null && activeKey !== key;
  const chartConfig = Object.fromEntries(
    segments.map((s) => [s.key, { label: s.label, color: s.color }]),
  ) satisfies ChartConfig;

  const data = segments
    .filter((s) => s.value > 0)
    .map((s) => ({ name: s.key, value: s.value, fill: s.color }));

  return (
    <div className="flex items-center gap-5">
      <ChartContainer
        config={chartConfig}
        role="img"
        aria-label={`${total} ${totalLabel}`}
        className="aspect-square size-36 flex-none"
        onPointerLeave={() => setActiveKey(null)}
      >
        <PieChart>
          <Pie
            data={TRACK}
            dataKey="value"
            innerRadius={55}
            outerRadius={63}
            isAnimationActive={false}
            stroke="none"
            shape={(props: PieSectorShapeProps) => (
              <Sector
                {...props}
                className={cn(
                  "transition-opacity",
                  activeKey !== null && "opacity-0",
                )}
              />
            )}
          >
            <Label
              content={({ viewBox }) => {
                if (!viewBox || !("cx" in viewBox) || !("cy" in viewBox))
                  return null;
                return (
                  <text
                    x={viewBox.cx}
                    y={viewBox.cy}
                    textAnchor="middle"
                    dominantBaseline="middle"
                  >
                    <tspan
                      x={viewBox.cx}
                      y={viewBox.cy}
                      className="fill-foreground text-[28px] font-semibold"
                    >
                      {total}
                    </tspan>
                    <tspan
                      x={viewBox.cx}
                      y={(viewBox.cy ?? 0) + 22}
                      className="fill-muted-foreground text-xs"
                    >
                      {totalLabel}
                    </tspan>
                  </text>
                );
              }}
            />
          </Pie>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={53}
            outerRadius={65}
            isAnimationActive={active}
            onAnimationEnd={markPlayed}
            shape={(props: PieSectorShapeProps) => (
              <RoundedArc {...props} dim={dim(String(props.name))} />
            )}
            onMouseEnter={(sector) => setActiveKey(String(sector.name))}
            paddingAngle={data.length > 1 ? gap : 0}
            startAngle={90}
            endAngle={-270}
            stroke="none"
          />
        </PieChart>
      </ChartContainer>

      <ul
        className="flex min-w-0 flex-1 flex-col gap-2.5"
        onPointerLeave={() => setActiveKey(null)}
      >
        {segments.map((s) => (
          <li
            key={s.key}
            className={cn(
              "flex items-center justify-between gap-2 text-[13px] transition-opacity",
              dim(s.key) && "opacity-40",
            )}
            onPointerEnter={() => setActiveKey(s.key)}
          >
            <span className="flex min-w-0 items-center gap-2 text-kb-text-2">
              <span
                aria-hidden="true"
                className="size-3 flex-none rounded-full border-[4px]"
                style={{ borderColor: s.color }}
              />
              <span className="truncate">{s.label}</span>
            </span>
            <span className="font-semibold">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
