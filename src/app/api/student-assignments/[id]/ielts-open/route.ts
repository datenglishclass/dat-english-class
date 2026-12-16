import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { BridgeError, ieltsTicket, testUrl } from "@/lib/ielts-bridge";

/**
 * Student taps "Làm bài": get a one-time ticket from IELTS DAT English (valid 3 minutes)
 * and send back the address that opens this test there, already signed in.
 */
export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Chỉ học sinh mới mở được bài này." }, { status: 403 });
  }
  const { id } = await context.params;
  const row = await queryOne<{
    student_id: string;
    ielts_test_id: string;
    ielts_mode: string;
    ielts_class_code: string;
  }>(
    `SELECT sa.student_id, a.ielts_test_id, a.ielts_mode, c.ielts_class_code
     FROM student_assignments sa
     JOIN assignments a ON a.id = sa.assignment_id
     JOIN classes c ON c.id = sa.class_id
     WHERE sa.id = ?`,
    [id]
  );
  if (!row || row.student_id !== user.id) {
    return NextResponse.json({ error: "Không tìm thấy bài này." }, { status: 404 });
  }
  if (!row.ielts_test_id) {
    return NextResponse.json({ error: "Bài này không làm trên IELTS DAT English." }, { status: 400 });
  }
  if (!row.ielts_class_code) {
    return NextResponse.json(
      { error: "Lớp chưa nối với IELTS DAT English. Con báo thầy cô nhé." },
      { status: 409 }
    );
  }
  try {
    const t = await ieltsTicket(row.ielts_class_code, user.id, user.name);
    return NextResponse.json({ url: testUrl(t.ticket, row.ielts_test_id, row.ielts_mode, id) });
  } catch (e) {
    const msg = e instanceof BridgeError ? e.message : "Chưa mở được bài. Thử lại sau ít phút.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
