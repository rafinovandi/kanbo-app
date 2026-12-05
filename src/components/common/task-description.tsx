"use client";

import { Code1 } from "iconsax-react";
import {
  useId,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";

import CheckboxIcon from "@/components/common/checkbox-icon";
import DescriptionCodeBlock from "@/components/common/description-code-block";
import DescriptionEditor from "@/components/common/description-editor";
import DescriptionFormatToolbar from "@/components/common/description-format-toolbar";
import { Button } from "@/components/ui/button";
import useDescriptionEditing from "@/hooks/use-description-editing";
import {
  lineStartInBlock,
  parseDescription,
  parseInline,
  parseLines,
  toBlockOffset,
  toggleChecked,
  type InlineToken,
} from "@/lib/task-description";
import { cn } from "@/lib/utils";
import { TASK_LIMITS } from "@/validations/task";

const PLACEHOLDER = "Type a description here…";
const TEXT_CLASS = "text-sm leading-[1.7] text-kb-text-2";
const HEADING_CLASS = ["text-xl", "text-base"];

function renderInline(tokens: InlineToken[]): ReactNode[] {
  return tokens.map((token, index) => {
    if (token.type === "text") return token.text;
    if (token.type === "code")
      return (
        <code
          key={index}
          className="rounded-[6px] bg-kb-gray-tint px-1.5 py-0.5 font-mono text-[13px] text-foreground dark:bg-kb-line"
        >
          {token.text}
        </code>
      );
    const children = renderInline(token.children);
    if (token.type === "bold") return <strong key={index}>{children}</strong>;
    if (token.type === "italic") return <em key={index}>{children}</em>;
    return <s key={index}>{children}</s>;
  });
}

// The text node and offset under a point on screen (the standard call, or the older WebKit one).
function caretAtPoint(
  x: number,
  y: number,
): { node: Node; offset: number } | null {
  const doc = document as unknown as {
    caretPositionFromPoint?: (
      x: number,
      y: number,
    ) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  const position = doc.caretPositionFromPoint?.(x, y);
  if (position) return { node: position.offsetNode, offset: position.offset };
  const range = doc.caretRangeFromPoint?.(x, y);
  return range
    ? { node: range.startContainer, offset: range.startOffset }
    : null;
}

// The view of a text block. Every source line is one line here too (a blank line keeps its height), so the text barely
// jumps when it switches to the editor. Headings are larger here only; the editor keeps one size so the caret lines up.
// A checklist box ticks its item (`onToggle` with the line index) without starting the editor.
function renderText(
  text: string,
  onToggle: (lineIndex: number) => void,
): ReactNode[] {
  return parseLines(text).map((line, index) => {
    if (line.type === "blank")
      return (
        <div
          key={index}
          data-line={index}
          className="h-[1.7em]"
          aria-hidden="true"
        />
      );
    const inline = renderInline(parseInline(line.text));
    if (line.type === "heading") {
      return (
        <div
          key={index}
          data-line={index}
          role="heading"
          aria-level={line.marker.trim().length + 1}
          className={cn(
            "font-semibold text-foreground",
            HEADING_CLASS[line.marker.trim().length - 1],
          )}
        >
          {inline}
        </div>
      );
    }
    if (line.type === "check") {
      return (
        <div
          key={index}
          data-line={index}
          className="flex items-start gap-2 whitespace-pre-wrap"
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={line.checked}
            aria-label={line.text.trim() || "Checklist item"}
            onClick={(event) => {
              event.stopPropagation();
              onToggle(index);
            }}
            onKeyDown={(event) => event.stopPropagation()}
            className={cn(
              "flex h-[1.7em] flex-none cursor-pointer items-center rounded-[4px] outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              line.checked ? "text-kb-blue" : "text-muted-foreground",
            )}
          >
            <CheckboxIcon checked={!!line.checked} />
          </button>
          <span
            className={cn(
              "min-w-0",
              line.checked && "text-muted-foreground line-through",
            )}
          >
            {inline}
          </span>
        </div>
      );
    }
    if (line.type === "item") {
      return (
        <div key={index} data-line={index} className="whitespace-pre-wrap">
          <span className="text-muted-foreground">
            {line.marker.replace(/^-/, "•")}
          </span>
          {inline}
        </div>
      );
    }
    if (line.type === "description") {
      return (
        <div
          key={index}
          data-line={index}
          className="whitespace-pre-wrap text-muted-foreground"
        >
          {line.marker}
          {inline}
        </div>
      );
    }
    return (
      <div key={index} data-line={index} className="whitespace-pre-wrap">
        {inline}
      </div>
    );
  });
}

const FOCUS_CLASS =
  "rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
// The click-to-continue space under the text, the same in the read view and the editor: when the heights differ,
// starting to edit at the bottom of the scroll shortens the dialog and the browser clamps the scroll (a jump).
const END_SPACE_CLASS = "min-h-8 w-full cursor-text";

// The description of a task, used by Add Task and the task modal. The text lives in the parent (`value`/`onChange`).
// With `alwaysEditing` it is a plain field that goes out with its form (`name`); otherwise it shows text and code
// blocks, and clicking the text starts editing (`onEditStart`). Pasted code and the Code Block button turn into
// fenced blocks; selected text can be made **bold**, *italic* or ~~struck through~~ (Markdown markers in the text) or
// a checklist, whose boxes can be ticked in the view too.
// Remount it (`key`) to go back to the view.
export default function TaskDescription({
  value,
  onChange,
  name,
  invalid,
  alwaysEditing,
  onEditStart,
}: {
  value: string;
  onChange: (value: string) => void;
  name?: string;
  invalid?: boolean;
  alwaysEditing?: boolean;
  onEditStart?: () => void;
}) {
  const [editingByClick, setEditingByClick] = useState(false);
  const editing = !!alwaysEditing || editingByClick;
  const labelId = useId();
  const {
    viewRef,
    areaRef,
    handlers,
    toolbar,
    format,
    checklist,
    addCodeBlock,
    startAt,
  } = useDescriptionEditing({
    value,
    onChange,
    focusOnStart: editingByClick && !alwaysEditing,
  });

  const edit = (caret?: number, top?: number) => {
    startAt(caret, top);
    setEditingByClick(true);
    onEditStart?.();
  };

  const focusEnd = () => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ selection: { anchor: view.state.doc.length } });
    view.focus();
  };

  const editAtEnd = () => {
    if (value && !value.endsWith("\n")) onChange(`${value}\n\n`);
    edit();
  };

  const editAtClick = (
    event: MouseEvent<HTMLElement>,
    block: { text: string; start: number },
  ) => {
    if (window.getSelection()?.toString()) return;
    const point = caretAtPoint(event.clientX, event.clientY);
    const line = (
      point?.node instanceof Element ? point.node : point?.node.parentElement
    )?.closest<HTMLElement>("[data-line]");
    if (!point || !line) return edit();
    const range = document.createRange();
    range.setStart(line, 0);
    range.setEnd(point.node, point.offset);
    const caret = document.createRange();
    caret.setStart(point.node, point.offset);
    const caretBox = caret.getBoundingClientRect();
    edit(
      block.start +
        toBlockOffset(
          block.text,
          Number(line.dataset.line),
          range.toString().length,
        ),
      caretBox.height ? caretBox.top : line.getBoundingClientRect().top,
    );
  };

  const toggleBox = (block: { text: string; start: number }, line: number) =>
    onChange(
      toggleChecked(value, block.start + lineStartInBlock(block.text, line)),
    );

  const editOnKey = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    edit();
  };

  const blocks = parseDescription(value);
  const hasText = blocks.some((block) => block.type === "text");

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex min-h-8 items-center gap-2">
        <label id={labelId} className="text-[15px] font-semibold">
          Description
        </label>
        {editing && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto gap-1.5"
            onClick={addCodeBlock}
          >
            <Code1
              size={16}
              variant="Linear"
              color="currentColor"
              aria-hidden
            />
            Code Block
          </Button>
        )}
      </div>

      <div ref={areaRef} className="relative min-h-[120px]">
        {editing && toolbar && (
          <DescriptionFormatToolbar
            {...toolbar}
            onFormat={format}
            onChecklist={checklist}
          />
        )}
        {editing ? (
          <div className="flex flex-col gap-3">
            <DescriptionEditor
              value={value}
              viewRef={viewRef}
              handlers={handlers}
              placeholder={PLACEHOLDER}
              maxLength={TASK_LIMITS.description}
              labelledBy={labelId}
              invalid={invalid}
              className={TEXT_CLASS}
            />
            {!alwaysEditing && (
              <div
                aria-hidden
                onMouseDown={(event) => {
                  event.preventDefault();
                  focusEnd();
                }}
                className={END_SPACE_CLASS}
              />
            )}
            {name && <input type="hidden" name={name} value={value} />}
          </div>
        ) : blocks.length === 0 ? (
          <button
            type="button"
            onClick={() => edit()}
            className={cn(
              "w-full text-left text-muted-foreground",
              FOCUS_CLASS,
              TEXT_CLASS,
            )}
          >
            {PLACEHOLDER}
          </button>
        ) : (
          <div className="flex flex-col gap-3">
            {blocks.map((block, index) =>
              block.type === "code" ? (
                <DescriptionCodeBlock
                  key={index}
                  lang={block.lang}
                  code={block.code}
                />
              ) : (
                <div
                  key={index}
                  role="button"
                  tabIndex={0}
                  onClick={(event) => editAtClick(event, block)}
                  onKeyDown={editOnKey}
                  className={cn(
                    "flex cursor-text flex-col [overflow-wrap:anywhere]",
                    FOCUS_CLASS,
                    TEXT_CLASS,
                  )}
                >
                  {renderText(block.text, (line) => toggleBox(block, line))}
                </div>
              ),
            )}
            <button
              type="button"
              onClick={editAtEnd}
              className={cn(
                END_SPACE_CLASS,
                "text-left text-muted-foreground",
                FOCUS_CLASS,
                TEXT_CLASS,
              )}
            >
              {hasText ? (
                <span className="sr-only">Add more text</span>
              ) : (
                "Add more text…"
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
