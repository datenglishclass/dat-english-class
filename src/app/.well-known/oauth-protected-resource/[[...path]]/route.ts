import { NextResponse } from "next/server";
import { MCP_PATH, SCOPE, publicOrigin } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

/** RFC 9728: tells Claude which server signs people in for /api/mcp. */
export function GET(req: Request) {
  const origin = publicOrigin(req.headers);
  return NextResponse.json({
    resource: `${origin}${MCP_PATH}`,
    resource_name: "DAT'S ENGLISH CLASS",
    authorization_servers: [origin],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ["header"],
  });
}
