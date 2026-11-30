import { useCallback, useLayoutEffect, useRef } from "react";

const GHOST = ".kb-column .kb-board-card[data-dnd-placeholder]";
const GHOST_OPACITY = 0.4;
const TIMING = { duration: 200, easing: "cubic-bezier(0.25, 1, 0.5, 1)" };

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const columnOf = (element: Element | null | undefined) =>
  element?.closest<HTMLElement>("[data-column-id]")?.dataset.columnId;

// When the dragged card moves to another column, its ghost (dnd-kit's placeholder, faded by globals.css) shrinks away
// from the old slot and grows into the new one. `column` is the column the dragged card is in, null when nothing is
// dragged; call the returned `leave` just before the card changes column, while the ghost is still in its old slot.
export default function useDragGhost(column: string | null) {
  const last = useRef<string | null>(null);
  const left = useRef<string | null>(null);

  useLayoutEffect(() => {
    const previous = last.current;
    last.current = column;
    if (previous !== column) left.current = null;
    if (!column || !previous || previous === column || reducedMotion()) return;
    requestAnimationFrame(() => {
      const entered = document.querySelector<HTMLElement>(GHOST);
      if (columnOf(entered) !== column) return;
      entered?.animate(
        [
          { opacity: 0, scale: "0.9" },
          { opacity: GHOST_OPACITY, scale: "1" },
        ],
        TIMING,
      );
    });
  }, [column]);

  // Several moves can arrive before React renders the card in its new column; only the first one leaves.
  return useCallback(() => {
    const from = last.current;
    if (!from || left.current === from) return;
    left.current = from;
    const ghost = document.querySelector<HTMLElement>(GHOST);
    const section = ghost?.closest("section");
    if (!ghost || !section || columnOf(ghost) !== from || reducedMotion())
      return;
    const box = ghost.getBoundingClientRect();
    const leaving = ghost.cloneNode(true) as HTMLElement;
    leaving.removeAttribute("data-dnd-placeholder");
    Object.assign(leaving.style, {
      position: "fixed",
      top: `${box.top}px`,
      left: `${box.left}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
      margin: "0",
      pointerEvents: "none",
    });
    section.append(leaving);
    const exit = leaving.animate(
      [
        { opacity: GHOST_OPACITY, scale: "1" },
        { opacity: 0, scale: "0.9" },
      ],
      { ...TIMING, fill: "forwards" },
    );
    exit.onfinish = exit.oncancel = () => leaving.remove();
  }, []);
}
