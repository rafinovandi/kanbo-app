import { handleMcp } from "@/lib/agent/mcp";

export async function POST(request: Request, ctx: RouteContext<"/api/agent/mcp/[projectKey]">) {
  const { projectKey } = await ctx.params;
  return handleMcp(request, projectKey);
}

const notAllowed = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export const GET = notAllowed;
export const DELETE = notAllowed;
