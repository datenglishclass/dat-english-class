import { NextResponse } from "next/server";
import { z } from "zod";
import { SCOPE, clientForRedirect } from "@/lib/mcp/oauth";

const schema = z.object({ redirect_uris: z.array(z.string().max(500)).min(1).max(5) });

/**
 * Dynamic client registration (RFC 7591). Nothing is stored: there are only two
 * possible clients, told apart by where they ask to be sent back to.
 */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_client_metadata" }, { status: 400 });
  }
  const uris = parsed.data.redirect_uris;
  const kinds = uris.map(clientForRedirect);
  const client = kinds[0];
  if (!client || kinds.some((k) => k?.id !== client.id)) {
    return NextResponse.json(
      { error: "invalid_redirect_uri", error_description: "Only Claude can connect to this site." },
      { status: 400 }
    );
  }
  return NextResponse.json(
    {
      client_id: client.id,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: client.name,
      redirect_uris: uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: SCOPE,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
