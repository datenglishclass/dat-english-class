import { NextResponse } from "next/server";
import { ensureDbReady } from "@/lib/db";
import { OAuthError, exchangeCode, refreshGrant } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  const form = new URLSearchParams(await req.text());
  const get = (k: string) => form.get(k) ?? "";
  try {
    await ensureDbReady();
    if (get("grant_type") === "authorization_code") {
      if (!get("code") || !get("code_verifier") || !get("redirect_uri")) {
        throw new OAuthError("invalid_request", "code, code_verifier and redirect_uri are required");
      }
      const tokens = await exchangeCode({
        code: get("code"),
        clientId: get("client_id"),
        redirectUri: get("redirect_uri"),
        verifier: get("code_verifier"),
      });
      return NextResponse.json(tokens, { headers: noStore });
    }
    if (get("grant_type") === "refresh_token") {
      if (!get("refresh_token")) throw new OAuthError("invalid_request", "refresh_token is required");
      return NextResponse.json(await refreshGrant(get("refresh_token"), get("client_id")), { headers: noStore });
    }
    throw new OAuthError("unsupported_grant_type", "use authorization_code or refresh_token");
  } catch (err) {
    if (err instanceof OAuthError) {
      return NextResponse.json(
        { error: err.code, error_description: err.message },
        { status: 400, headers: noStore }
      );
    }
    console.error("oauth token failed", err);
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: noStore });
  }
}
