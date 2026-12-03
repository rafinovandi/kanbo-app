import assert from "node:assert/strict";
import test from "node:test";

import {
  bulletize,
  editorRanges,
  continueList,
  hasChecklist,
  indentEmptyItem,
  parseDescription,
  parseLines,
  toBlockOffset,
  toggleChecked,
  toggleChecklist,
  toRawOffset,
} from "./task-description.ts";

test("parseLines reads headings, items, descriptions and blanks", () => {
  const lines = parseLines("# Title\n## Sub\nintro\n- a\n   about a\n\n1. one");
  assert.deepEqual(
    lines.map((line) => line.type),
    ["heading", "heading", "text", "item", "description", "blank", "item"],
  );
  assert.deepEqual(lines[0], { type: "heading", marker: "# ", text: "Title" });
  assert.deepEqual(lines[3], { type: "item", marker: "- ", text: "a" });
  assert.deepEqual(lines[4], {
    type: "description",
    marker: "   ",
    text: "about a",
  });
  assert.equal(lines[6].marker, "1. ");
});

test("parseLines leaves '#' without a space and mid-line markers alone", () => {
  assert.deepEqual(parseLines("#tag and 2 - 1"), [
    { type: "text", marker: "", text: "#tag and 2 - 1" },
  ]);
});

test("parseLines keeps every line so marker + text is the original", () => {
  const source = "# T\n- a\n   d\n\n  x";
  assert.equal(
    parseLines(source)
      .map((line) => line.marker + line.text)
      .join("\n"),
    source,
  );
});

test("Enter on an item starts the next one", () => {
  assert.deepEqual(continueList("- a", 3, false), {
    value: "- a\n- ",
    cursor: 6,
  });
  assert.deepEqual(continueList("1. test", 7, false), {
    value: "1. test\n2. ",
    cursor: 11,
  });
});

test("Enter on an empty item ends the list", () => {
  assert.deepEqual(continueList("- a\n- ", 6, false), {
    value: "- a\n",
    cursor: 4,
  });
});

test("Shift+Enter adds a description line, Enter after it starts the next item", () => {
  const described = continueList("1. test", 7, true);
  assert.deepEqual(described, { value: "1. test\n   ", cursor: 11 });
  assert.deepEqual(continueList("1. test\n   more", 15, false), {
    value: "1. test\n   more\n2. ",
    cursor: 19,
  });
  assert.deepEqual(continueList("1. test\n   ", 11, false), {
    value: "1. test\n2. ",
    cursor: 11,
  });
});

test("Enter elsewhere is left to the browser", () => {
  assert.equal(continueList("plain", 5, false), null);
  assert.equal(continueList("- a b", 3, false), null);
});

test("Tab turns an empty item into a description line", () => {
  assert.deepEqual(indentEmptyItem("1. test\n2. ", 11), {
    value: "1. test\n   ",
    cursor: 11,
  });
  assert.equal(indentEmptyItem("2. ", 3), null);
});

test("a space after '-' at line start becomes a dot while typing", () => {
  assert.deepEqual(bulletize("", "- ", 2), { value: "• ", cursor: 2 });
  assert.deepEqual(bulletize("a\n-", "a\n- ", 4), {
    value: "a\n• ",
    cursor: 4,
  });
  assert.equal(bulletize("a -", "a - ", 4), null);
  assert.equal(bulletize("- x", "- ", 2), null);
});

test("dot items behave like dash items", () => {
  assert.deepEqual(continueList("• a", 3, false), {
    value: "• a\n• ",
    cursor: 6,
  });
  assert.equal(parseLines("• a\n• b")[0].type, "item");
});

test("toRawOffset skips markers that are not visible", () => {
  assert.equal(toRawOffset("plain", 3), 3);
  assert.equal(toRawOffset("a **bold** b", 4), 6);
  assert.equal(toRawOffset("a `code` b", 3), 4);
  assert.equal(toRawOffset("a **bold** b", 99), 12);
});

test("toBlockOffset finds the caret in a block", () => {
  const text = "# Title\n- a **b**\n\nlast";
  assert.equal(toBlockOffset(text, 0, 3), 5);
  assert.equal(toBlockOffset(text, 1, 5), 8 + 2 + 2 + 3 - 1 + 1);
  assert.equal(toBlockOffset(text, 3, 2), text.length - 2);
});

test("parseDescription tells where a text block starts", () => {
  const source = "\n\n  intro\n```js\nx\n```\nend";
  const blocks = parseDescription(source);
  assert.equal(source.slice(blocks[0].start, blocks[0].start + 5), "intro");
  assert.equal(source.slice(blocks[2].start), "end");
});

test("parseDescription accepts a file name after the fence", () => {
  const blocks = parseDescription("```app.js\nconst a = 1;\n```");
  assert.deepEqual(blocks, [
    { type: "code", lang: "app.js", code: "const a = 1;" },
  ]);
});

test("editorRanges hides inline markers and styles the text between them", () => {
  const doc = "a **b** *c* ~~d~~ `e`";
  const { hidden, styled } = editorRanges(doc);
  assert.deepEqual(
    hidden.map(([from, to]) => doc.slice(from, to)),
    ["**", "**", "*", "*", "~~", "~~", "`", "`"],
  );
  assert.deepEqual(
    styled.map(({ from, to, style }) => `${style}:${doc.slice(from, to)}`),
    ["bold:b", "italic:c", "strike:d", "code:e"],
  );
});

test("editorRanges handles nesting, line markers and code fences", () => {
  const doc = "# ***x***\n- item\n```js\n**not bold**\n```";
  const { hidden, styled } = editorRanges(doc);
  assert.deepEqual(
    hidden.map(([from]) => from).sort((a, b) => a - b),
    [2, 4, 6, 7],
  );
  assert.deepEqual(
    styled.map(({ from, to, style }) => `${style}:${doc.slice(from, to)}`),
    [
      "dim:# ",
      "heading:***x***",
      "italic:x",
      "bold:*x*",
      "dim:- ",
      "muted:```js",
      "muted:**not bold**",
      "muted:```",
    ],
  );
});

test("parseLines reads checklist items with the list marker and box as the marker", () => {
  const lines = parseLines(
    "- [ ] one\n• [x] two\n2. [X] three\n- [y] no\n-[ ] no\n- [ ]",
  );
  assert.deepEqual(lines[0], {
    type: "check",
    marker: "- [ ] ",
    text: "one",
    checked: false,
  });
  assert.deepEqual(lines[1], {
    type: "check",
    marker: "• [x] ",
    text: "two",
    checked: true,
  });
  assert.equal(lines[2].checked, true);
  assert.equal(lines[3].type, "item");
  assert.equal(lines[4].type, "text");
  assert.deepEqual(lines[5], {
    type: "check",
    marker: "- [ ]",
    text: "",
    checked: false,
  });
});

test("toBlockOffset skips the hidden marker of a checklist item", () => {
  assert.equal(toBlockOffset("intro\n- [ ] buy milk", 1, 3), 6 + 6 + 3);
});

test("continueList adds an empty box after a checklist item and ends on an empty one", () => {
  assert.deepEqual(continueList("- [x] a", 7, false), {
    value: "- [x] a\n- [ ] ",
    cursor: 14,
  });
  assert.deepEqual(continueList("1. [ ] a", 8, false), {
    value: "1. [ ] a\n2. [ ] ",
    cursor: 16,
  });
  assert.deepEqual(continueList("- a\n- [ ] ", 10, false), {
    value: "- a\n",
    cursor: 4,
  });
});

test("toggleChecklist turns every selected line into a checklist item and back", () => {
  const source = "# Plan\nfirst\n• second\n\n3. third\nlast";
  const on = toggleChecklist(source, 9, 25);
  assert.equal(
    on.value,
    "# Plan\n- [ ] first\n• [ ] second\n\n3. [ ] third\nlast",
  );
  assert.equal(hasChecklist(on.value, on.start, on.end), true);
  const off = toggleChecklist(on.value, on.start, on.end);
  assert.equal(off.value, "# Plan\nfirst\nsecond\n\n3. third\nlast");
});

test("toggleChecklist completes a mixed selection instead of removing", () => {
  const { value } = toggleChecklist("- [x] done\nnext", 0, 12);
  assert.equal(value, "- [x] done\n- [ ] next");
  assert.equal(hasChecklist("- [x] done\nnext", 0, 12), false);
});

test("toggleChecked flips the box of the line at an offset", () => {
  const source = "a\n- [ ] one\n2. [x] two";
  assert.equal(toggleChecked(source, 2), "a\n- [x] one\n2. [x] two");
  assert.equal(toggleChecked(source, 12), "a\n- [ ] one\n2. [ ] two");
  assert.equal(toggleChecked(source, 0), source);
});

test("editorRanges hides the list marker of checklist items, marks their boxes and strikes ticked ones", () => {
  const { boxes, styled, hidden } = editorRanges("- [ ] a\n2. [x] done");
  assert.deepEqual(hidden, [
    [0, 2],
    [8, 11],
  ]);
  assert.deepEqual(boxes, [
    { from: 2, to: 6, checked: false },
    { from: 11, to: 15, checked: true },
  ]);
  assert.ok(
    styled.some((r) => r.style === "done" && r.from === 15 && r.to === 19),
  );
  assert.ok(!styled.some((r) => r.style === "done" && r.from < 8));
});
