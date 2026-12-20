import { NextResponse } from "next/server";
import { SCOPE, publicOrigin } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

/** RFC 8414 metadata. */
export function GET(req: Request) {
  const origin = publicOrigin(req.headers);
  return NextResponse.json({
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    scopes_supported: [SCOPE],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"],
    code_challenge_methods_supported: ["S256"],
  });
}
