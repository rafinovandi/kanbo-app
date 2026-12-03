import type { EditorView } from "@codemirror/view";
import { useLayoutEffect, useRef, useState } from "react";

import type { DescriptionEditorHandlers } from "@/components/common/description-editor";
import {
  bulletize,
  continueList,
  detectLanguage,
  hasChecklist,
  hasInlineMarker,
  indentEmptyItem,
  insertCodeBlock,
  looksLikeCode,
  toggleChecklist,
  toggleInlineMarker,
  type InlineMarker,
} from "@/lib/task-description";

const TOOLBAR_HALF_WIDTH = 68;
const TOOLBAR_OFFSET = 44;
const SHORTCUTS: Record<string, InlineMarker> = { b: "**", i: "*", x: "~~" };
const MARKERS: InlineMarker[] = ["**", "*", "~~"];

function scrollParent(element: HTMLElement | null) {
  for (let node = element?.parentElement; node; node = node.parentElement)
    if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node;
  return null;
}

// What typing does in the description editor: lists continue on Enter, "- " and "1. " start one, Tab indents an
// empty item, pasted code and the Code Block button become fenced blocks, selected text gets **bold**, *italic* or
// ~~strikethrough~~ from the toolbar or Cmd/Ctrl+B, I, Shift+X, and the selected lines become a checklist ("- [ ]"). Pass `handlers` and `viewRef` to DescriptionEditor and
// put `areaRef` on the box the toolbar is positioned in. Call `startAt` before `focusOnStart` turns on: the editor
// then takes focus at its caret (or the end) and keeps the caret where it was on screen.
export default function useDescriptionEditing({
  value,
  onChange,
  focusOnStart,
}: {
  value: string;
  onChange: (value: string) => void;
  focusOnStart: boolean;
}) {
  const viewRef = useRef<EditorView | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const cursor = useRef<{ start: number; end: number } | null>(null);
  const start = useRef<{
    caret: number | null;
    top: number | null;
    scroller: HTMLElement | null;
    scrollTop: number;
  } | null>(null);
  const [selection, setSelection] = useState<{
    start: number;
    end: number;
    top: number;
    left: number;
  } | null>(null);

  // After an edit made here, put the selection where the edit says.
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (cursor.current === null || !view) return;
    view.dispatch({
      selection: { anchor: cursor.current.start, head: cursor.current.end },
      scrollIntoView: true,
    });
    view.focus();
    cursor.current = null;
  }, [value]);

  // CodeMirror's focus() keeps the scroll position and writes the caret into the page; focusing the content element
  // alone lets the browser put the caret at the start, which CodeMirror then reads back.
  // During the swap to the editor the content is briefly short and the browser clamps the scroll (often to the top),
  // so the scroll is set again to keep the caret where the clicked text was on screen.
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!focusOnStart || !view) return;
    const from = start.current;
    start.current = null;
    const at = Math.min(from?.caret ?? value.length, value.length);
    view.dispatch({ selection: { anchor: at } });
    view.focus();
    if (!from?.scroller) return;
    const caretTop = from.top === null ? null : view.coordsAtPos(at)?.top;
    from.scroller.scrollTop =
      from.top === null || caretTop == null
        ? from.scrollTop
        : from.scroller.scrollTop + caretTop - from.top;
    // Only when editing starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusOnStart]);

  const apply = (next: { value: string; cursor: number }) => {
    cursor.current = { start: next.cursor, end: next.cursor };
    onChange(next.value);
  };

  const trackSelection = () => {
    const view = viewRef.current;
    const area = areaRef.current;
    const range = view?.state.selection.main;
    if (!view || !area || !range || range.empty || !view.hasFocus)
      return setSelection(null);
    const from = view.coordsAtPos(range.from, 1);
    const to = view.coordsAtPos(range.to, -1);
    if (!from || !to) return setSelection(null);
    const box = area.getBoundingClientRect();
    const middle = from.top === to.top ? (from.left + to.left) / 2 : from.left;
    const left = Math.min(
      Math.max(middle - box.left, TOOLBAR_HALF_WIDTH),
      Math.max(area.clientWidth - TOOLBAR_HALF_WIDTH, TOOLBAR_HALF_WIDTH),
    );
    setSelection({
      start: range.from,
      end: range.to,
      top: from.top - box.top - TOOLBAR_OFFSET,
      left,
    });
  };

  const format = (marker: InlineMarker) => {
    const range = viewRef.current?.state.selection.main;
    if (!range) return;
    const next = toggleInlineMarker(value, range.from, range.to, marker);
    cursor.current = { start: next.start, end: next.end };
    onChange(next.value);
  };

  const checklist = () => {
    const range = viewRef.current?.state.selection.main;
    if (!range) return;
    const next = toggleChecklist(value, range.from, range.to);
    cursor.current = { start: next.start, end: next.end };
    onChange(next.value);
  };

  const addCodeBlock = () => {
    const range = viewRef.current?.state.selection.main;
    apply(
      insertCodeBlock(
        value,
        range?.from ?? value.length,
        range?.to ?? value.length,
      ),
    );
  };

  const onKeyDown = (event: KeyboardEvent, view: EditorView) => {
    if (event.isComposing) return false;
    const { from, to } = view.state.selection.main;
    const plain = !event.metaKey && !event.ctrlKey && !event.altKey;
    if (plain && (event.key === "Enter" || event.key === "Tab")) {
      const next =
        from !== to
          ? null
          : event.key === "Enter"
            ? continueList(value, from, event.shiftKey)
            : event.shiftKey
              ? null
              : indentEmptyItem(value, from);
      if (next) {
        event.preventDefault();
        apply(next);
        return true;
      }
      // A plain line break (CodeMirror's own Enter would copy the indentation).
      if (event.key === "Enter") {
        event.preventDefault();
        view.dispatch(view.state.replaceSelection("\n"), {
          scrollIntoView: true,
          userEvent: "input",
        });
        return true;
      }
      return false;
    }
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return false;
    const marker = SHORTCUTS[event.key.toLowerCase()];
    if (
      !marker ||
      (marker === "~~" && !event.shiftKey) ||
      (marker !== "~~" && event.shiftKey)
    )
      return false;
    event.preventDefault();
    format(marker);
    return true;
  };

  const onPaste = (event: ClipboardEvent, view: EditorView) => {
    const pasted = event.clipboardData?.getData("text") ?? "";
    if (!looksLikeCode(pasted)) return false;
    event.preventDefault();
    const code = pasted.replace(/\n+$/, "");
    const { from, to } = view.state.selection.main;
    const merged = value.slice(0, from) + code + value.slice(to);
    apply(
      insertCodeBlock(merged, from, from + code.length, detectLanguage(pasted)),
    );
    return true;
  };

  const onInput = (typed: string, caret: number) => {
    const bullet = bulletize(value, typed, caret);
    if (bullet) apply(bullet);
    else onChange(typed);
  };

  const handlers: DescriptionEditorHandlers = {
    onInput,
    onKeyDown,
    onPaste,
    onSelectionChange: () => requestAnimationFrame(trackSelection),
    onBlur: () => setSelection(null),
  };

  const toolbar = selection && {
    top: selection.top,
    left: selection.left,
    active: Object.fromEntries(
      MARKERS.map((marker) => [
        marker,
        hasInlineMarker(value, selection.start, selection.end, marker),
      ]),
    ) as Record<InlineMarker, boolean>,
    checklist: hasChecklist(value, selection.start, selection.end),
  };

  return {
    viewRef,
    areaRef,
    handlers,
    toolbar,
    format,
    checklist,
    addCodeBlock,
    startAt: (caret?: number, top?: number) => {
      const scroller = scrollParent(areaRef.current);
      start.current = {
        caret: caret ?? null,
        top: top ?? null,
        scroller,
        scrollTop: scroller?.scrollTop ?? 0,
      };
    },
  };
}
