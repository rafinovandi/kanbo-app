// Project key: first 8 hex chars of the project UUID, used in the per-project MCP URL.
export function projectKeyOf(projectId: string): string {
  return projectId.slice(0, 8).toLowerCase();
}

export function matchesProjectKey(key: string, projectId: string): boolean {
  return /^[0-9a-f]{8}$/i.test(key) && key.toLowerCase() === projectKeyOf(projectId);
}

export function mcpEndpoint(appUrl: string, projectId: string): string {
  return `${appUrl}/api/agent/mcp/${projectKeyOf(projectId)}`;
}
