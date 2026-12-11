// Turns the name an MCP client announces in its initialize handshake (for example "claude-code") into a name for people.
// Claude Chat (claude.ai, Desktop, mobile) sends several names such as "Anthropic/ClaudeAI", so they all map to one label.
const KNOWN: [RegExp, string][] = [
  [/claude[\s_-]*code/i, "Claude Code"],
  [/^anthropic\b|claude[\s_-]*(ai|chat)/i, "Claude Chat"],
  [/claude/i, "Claude"],
  [/codex/i, "Codex"],
  [/cursor/i, "Cursor"],
  [/gemini/i, "Gemini"],
  [/copilot/i, "Copilot"],
  [/windsurf/i, "Windsurf"],
];

export function displayClientName(raw: string | null | undefined): string | null {
  const name = raw?.trim();
  if (!name) return null;
  const known = KNOWN.find(([pattern]) => pattern.test(name));
  if (known) return known[1];
  return name
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .slice(0, 64);
}

// The name to keep for a link from an MCP client's initialize. Claude Chat calls from Anthropic's servers with the
// "Claude-User" agent and can announce itself as Claude Code, so that agent decides first.
export function clientNameOf(
  clientInfo: unknown,
  userAgent: string | null | undefined,
): string {
  if (userAgent?.startsWith("Claude-User")) return "Claude Chat";
  const info =
    typeof clientInfo === "object" && clientInfo !== null
      ? (clientInfo as Record<string, unknown>)
      : {};
  const raw =
    typeof info.title === "string" && info.title.trim()
      ? info.title
      : typeof info.name === "string"
        ? info.name
        : "";
  return raw.trim().slice(0, 64);
}
