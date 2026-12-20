import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { issueCode, parseAuthorize, publicOrigin } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

const schema = z.object({ allow: z.boolean(), query: z.record(z.string(), z.string()) });

/** The teacher pressed Allow or Cancel on /oauth/authorize. */
export async function POST(req: Request) {
  await ensureBootstrapped();
  const origin = publicOrigin(req.headers);
  if (req.headers.get("origin") !== origin) {
    return NextResponse.json({ error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Chỉ thầy cô mới kết nối được Claude." }, { status: 403 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Yêu cầu không hợp lệ." }, { status: 400 });
  const request = parseAuthorize(parsed.data.query, origin);
  if (typeof request === "string") return NextResponse.json({ error: request }, { status: 400 });

  const url = new URL(request.redirectUri);
  if (parsed.data.allow) url.searchParams.set("code", await issueCode(user.id, request));
  else url.searchParams.set("error", "access_denied");
  if (request.state) url.searchParams.set("state", request.state);
  return NextResponse.json({ redirectTo: url.toString() }, { headers: { "Cache-Control": "no-store" } });
}
