import { cn } from "@/lib/utils";

const SVG = "http://www.w3.org/2000/svg";
const RECT = { x: "3", y: "3", width: "18", height: "18", rx: "5" };
const TICK = "M8 12.2l2.6 2.6L16 9.4";

// The box of a description checklist item, drawn in the iconsax Linear style: an outlined square, filled with a tick
// when checked. The tick takes the background color so it reads on the filled box in both themes.
export default function CheckboxIcon({
  checked,
  size = 16,
  className,
}: {
  checked: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect
        {...RECT}
        stroke="currentColor"
        strokeWidth="1.6"
        fill={checked ? "currentColor" : "none"}
      />
      {checked && (
        <path
          d={TICK}
          className="stroke-background"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

// The same box as a DOM node, for places outside React (the CodeMirror editor).
export function createCheckboxSvg(
  checked: boolean,
  size: number,
): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  const set = (node: Element, attributes: Record<string, string>) =>
    Object.entries(attributes).forEach(([key, value]) =>
      node.setAttribute(key, value),
    );
  set(svg, {
    width: `${size}`,
    height: `${size}`,
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": "true",
  });
  const rect = document.createElementNS(SVG, "rect");
  set(rect, {
    ...RECT,
    stroke: "currentColor",
    "stroke-width": "1.6",
    fill: checked ? "currentColor" : "none",
  });
  svg.appendChild(rect);
  if (checked) {
    const tick = document.createElementNS(SVG, "path");
    set(tick, {
      d: TICK,
      class: "stroke-background",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    svg.appendChild(tick);
  }
  return svg;
}
