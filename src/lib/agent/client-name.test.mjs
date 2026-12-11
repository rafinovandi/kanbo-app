import assert from "node:assert/strict";
import test from "node:test";

import { clientNameOf, displayClientName } from "./client-name.ts";

test("Claude Code is named Claude Code", () => {
  assert.equal(displayClientName("Claude Code"), "Claude Code");
  assert.equal(displayClientName("claude-code"), "Claude Code");
});

test("every name Claude Chat sends is named Claude Chat", () => {
  assert.equal(displayClientName("Anthropic"), "Claude Chat");
  assert.equal(displayClientName("Anthropic/Toolbox"), "Claude Chat");
  assert.equal(displayClientName("Anthropic/ClaudeAI"), "Claude Chat");
  assert.equal(displayClientName("claude-ai"), "Claude Chat");
  assert.equal(displayClientName("Claude Chat"), "Claude Chat");
});

test("other known clients keep their names", () => {
  assert.equal(displayClientName("codex-mcp-client"), "Codex");
  assert.equal(displayClientName("cursor-vscode"), "Cursor");
  assert.equal(displayClientName("claude-desktop-extension"), "Claude");
});

test("an unknown client is shown as it named itself", () => {
  assert.equal(displayClientName("my_custom-agent"), "My Custom Agent");
});

test("a missing name gives null, so the UI falls back to MCP client", () => {
  assert.equal(displayClientName(null), null);
  assert.equal(displayClientName("   "), null);
});

const claudeCode = { name: "claude-code", title: "Claude Code", version: "2.1.345" };

test("Claude Code from the terminal keeps its own title", () => {
  assert.equal(clientNameOf(claudeCode, "claude-code/2.1.345 (sdk-cli)"), "Claude Code");
});

test("Claude Chat is recognised by its agent even when it announces Claude Code", () => {
  assert.equal(clientNameOf({ ...claudeCode, version: "2.1.346-ccs" }, "Claude-User"), "Claude Chat");
  assert.equal(clientNameOf({ name: "Anthropic/ClaudeAI" }, "Claude-User"), "Claude Chat");
});

test("the setup call of Claude Chat falls back to its client name", () => {
  assert.equal(displayClientName(clientNameOf({ name: "Anthropic" }, "python-httpx/0.28.1")), "Claude Chat");
});

test("clientNameOf prefers the title, trims, and caps the length", () => {
  assert.equal(clientNameOf({ name: "codex-mcp-client" }, null), "codex-mcp-client");
  assert.equal(clientNameOf({ name: "x", title: "  Cursor  " }, null), "Cursor");
  assert.equal(clientNameOf({ name: "a".repeat(80) }, null).length, 64);
  assert.equal(clientNameOf(null, null), "");
});
