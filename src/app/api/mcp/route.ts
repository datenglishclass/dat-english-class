import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { SCOPE, publicOrigin, userFromBearer } from "@/lib/mcp/oauth";
import { createClassServer } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The connector Claude talks to (MCP over Streamable HTTP, stateless). Only a
 * teacher's OAuth token opens it; the website's login cookie does not count here.
 */
export async function POST(req: Request) {
  await ensureBootstrapped();
  const origin = publicOrigin(req.headers);
  const user = await userFromBearer(req.headers);
  if (!user) return unauthorized(origin);

  const server = createClassServer(user, origin);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(req);
}

function unauthorized(origin: string) {
  return Response.json(
    { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Sign in required" } },
    {
      status: 401,
      headers: {
        "WWW-Authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/api/mcp", scope="${SCOPE}"`,
      },
    }
  );
}

/** No server-to-client stream and no sessions to end. */
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
export const DELETE = GET;
