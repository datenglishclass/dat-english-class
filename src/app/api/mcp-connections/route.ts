import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { MCP_PATH, listConnections, publicOrigin, removeConnection } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

/** The teacher's own Claude connections (account page). */
export async function GET(req: Request) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Chỉ thầy cô xem được mục này." }, { status: 403 });
  }
  return NextResponse.json({
    url: `${publicOrigin(req.headers)}${MCP_PATH}`,
    connections: await listConnections(user.id),
  });
}

export async function DELETE(req: Request) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền." }, { status: 403 });
  }
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!(await removeConnection(user.id, id))) {
    return NextResponse.json({ error: "Kết nối này đã được ngắt trước đó." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
