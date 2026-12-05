"use client";

import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  Annotation,
  Compartment,
  EditorState,
  Prec,
  StateField,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  keymap,
  placeholder as placeholderText,
  WidgetType,
  type DecorationSet,
} from "@codemirror/view";
import { useLayoutEffect, useRef } from "react";

import { createCheckboxSvg } from "@/components/common/checkbox-icon";
import { editorRanges, type EditorStyle } from "@/lib/task-description";
import { cn } from "@/lib/utils";

const hide = Decoration.replace({});
const STYLES: Record<EditorStyle, Decoration> = {
  dim: Decoration.mark({ class: "text-kb-placeholder" }),
  muted: Decoration.mark({ class: "text-muted-foreground" }),
  heading: Decoration.mark({ class: "font-semibold text-foreground" }),
  code: Decoration.mark({
    class:
      "rounded-[4px] bg-kb-gray-tint px-1 font-mono text-[13px] text-foreground dark:bg-kb-line",
  }),
  bold: Decoration.mark({ class: "font-semibold text-foreground" }),
  italic: Decoration.mark({ class: "italic" }),
  strike: Decoration.mark({ class: "line-through" }),
  done: Decoration.mark({ class: "text-muted-foreground line-through" }),
};

// The "[ ]" or "[x]" of a checklist item shown as a box, the same size and spacing as in the view so nothing moves
// when editing starts; pressing it ticks the item without moving the caret.
class CheckboxWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super();
  }

  eq(other: CheckboxWidget) {
    return other.checked === this.checked;
  }

  toDOM(view: EditorView) {
    const box = document.createElement("span");
    box.className = cn(
      "mr-2 inline-flex h-[1.7em] cursor-pointer items-center align-top",
      this.checked ? "text-kb-blue" : "text-muted-foreground",
    );
    box.setAttribute("role", "checkbox");
    box.setAttribute("aria-checked", `${this.checked}`);
    box.setAttribute("aria-label", "Checklist item");
    box.appendChild(createCheckboxSvg(this.checked, 16));
    box.addEventListener("mousedown", (event) => {
      event.preventDefault();
      const at = view.posAtDOM(box) + 1;
      view.dispatch({
        changes: { from: at, to: at + 1, insert: this.checked ? " " : "x" },
      });
    });
    return box;
  }

  ignoreEvent() {
    return true;
  }
}

// The hidden markers and checklist boxes (see editorRanges) are atomic too, so the caret skips over them.
function decorate(doc: string): { all: DecorationSet; hidden: DecorationSet } {
  const { hidden, styled, boxes } = editorRanges(doc);
  const concealed = [
    ...hidden.map(([from, to]) => hide.range(from, to)),
    ...boxes.map(({ from, to, checked }) =>
      Decoration.replace({ widget: new CheckboxWidget(checked) }).range(
        from,
        to,
      ),
    ),
  ];
  return {
    all: Decoration.set(
      [
        ...concealed,
        ...styled.map(({ from, to, style }) => STYLES[style].range(from, to)),
      ],
      true,
    ),
    hidden: Decoration.set(concealed, true),
  };
}

const markdownDecorations = StateField.define<{
  all: DecorationSet;
  hidden: DecorationSet;
}>({
  create: (state) => decorate(state.doc.toString()),
  update: (value, tr) =>
    tr.docChanged ? decorate(tr.newDoc.toString()) : value,
  provide: (field) => [
    EditorView.decorations.from(field, (value) => value.all),
    EditorView.atomicRanges.of((view) => view.state.field(field).hidden),
  ],
});

const theme = EditorView.theme({
  "&": { backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "inherit",
    lineHeight: "inherit",
    overflow: "visible",
  },
  ".cm-content": {
    padding: "0",
    minHeight: "120px",
    caretColor: "var(--foreground)",
    overflowWrap: "anywhere",
  },
  ".cm-line": { padding: "0" },
  ".cm-placeholder": { color: "var(--muted-foreground)" },
});

// Changes that come from `value` (the parent's state), not from typing; they are not reported back.
const external = Annotation.define<boolean>();

export type DescriptionEditorHandlers = {
  onInput: (value: string, cursor: number) => void;
  onKeyDown: (event: KeyboardEvent, view: EditorView) => boolean;
  onPaste: (event: ClipboardEvent, view: EditorView) => boolean;
  onSelectionChange: (view: EditorView) => void;
  onBlur: () => void;
};

// The text field of a task description: a CodeMirror view kept in sync with `value`. The parent decides what typing,
// keys and pastes do through `handlers` and moves the selection through `viewRef`.
export default function DescriptionEditor({
  value,
  viewRef,
  handlers,
  placeholder,
  maxLength,
  labelledBy,
  invalid,
  className,
}: {
  value: string;
  viewRef: React.RefObject<EditorView | null>;
  handlers: DescriptionEditorHandlers;
  placeholder: string;
  maxLength: number;
  labelledBy: string;
  invalid?: boolean;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const handlersRef = useRef(handlers);
  const attributes = useRef(new Compartment());
  // The view can be destroyed and rebuilt while it has focus (React's dev double effects, Next hiding and showing a
  // page). The new view takes the caret and focus back, or the dialog's focus trap moves focus away from it.
  const keptFocus = useRef<{ anchor: number; head: number } | null>(null);

  useLayoutEffect(() => {
    handlersRef.current = handlers;
  });

  useLayoutEffect(() => {
    const view = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          history(),
          Prec.highest(
            EditorView.domEventHandlers({
              keydown: (event, view) =>
                handlersRef.current.onKeyDown(event, view),
              paste: (event, view) => handlersRef.current.onPaste(event, view),
              blur: () => handlersRef.current.onBlur(),
            }),
          ),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          EditorView.lineWrapping,
          EditorState.transactionFilter.of((tr) =>
            tr.docChanged &&
            !tr.annotation(external) &&
            tr.newDoc.length > maxLength &&
            tr.newDoc.length > tr.startState.doc.length
              ? []
              : tr,
          ),
          EditorView.updateListener.of((update) => {
            if (
              update.docChanged &&
              !update.transactions.some((tr) => tr.annotation(external))
            )
              handlersRef.current.onInput(
                update.state.doc.toString(),
                update.state.selection.main.head,
              );
            if (update.docChanged || update.selectionSet)
              handlersRef.current.onSelectionChange(update.view);
          }),
          markdownDecorations,
          placeholderText(placeholder),
          attributes.current.of([]),
          theme,
        ],
      }),
    });
    viewRef.current = view;
    const kept = keptFocus.current;
    keptFocus.current = null;
    if (kept) {
      const end = view.state.doc.length;
      view.dispatch({
        selection: {
          anchor: Math.min(kept.anchor, end),
          head: Math.min(kept.head, end),
        },
      });
      view.focus();
    }
    return () => {
      if (view.hasFocus) {
        const { anchor, head } = view.state.selection.main;
        keptFocus.current = { anchor, head };
      }
      view.destroy();
      viewRef.current = null;
    };
    // The view is created once; `value` changes are synced below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    viewRef.current?.dispatch({
      effects: attributes.current.reconfigure(
        EditorView.contentAttributes.of({
          "aria-labelledby": labelledBy,
          ...(invalid ? { "aria-invalid": "true" } : {}),
        }),
      ),
    });
  }, [labelledBy, invalid, viewRef]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value) return;
    let start = 0;
    while (
      start < current.length &&
      start < value.length &&
      current[start] === value[start]
    )
      start++;
    let end = 0;
    while (
      end < current.length - start &&
      end < value.length - start &&
      current[current.length - 1 - end] === value[value.length - 1 - end]
    )
      end++;
    view.dispatch({
      changes: {
        from: start,
        to: current.length - end,
        insert: value.slice(start, value.length - end),
      },
      annotations: external.of(true),
    });
  }, [value, viewRef]);

  return <div ref={hostRef} className={cn("min-h-[120px]", className)} />;
}
