import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import {
  assertTeacherOwnsClass,
  generatePassword,
  getCurrentUser,
  hashPassword,
} from "@/lib/auth";
import { LATE_JOIN_ASSIGNMENT_COLUMNS, lateJoinDocUrl } from "@/lib/assignment-doc";
import { execute, queryAll, queryOne } from "@/lib/db";
import { isDemoMode } from "@/lib/mode";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_ROWS = 80;
const schema = z.object({
  students: z
    .array(z.object({ name: z.string(), email: z.string(), targetBand: z.string().optional() }))
    .min(1)
    .max(MAX_ROWS),
});
const emailOk = z.string().email();
const COLORS = ["#38C6BD", "#FF9F38", "#4EA8DE", "#10B981", "#F59E0B", "#EC4899"];

type RowResult = {
  name: string;
  email: string;
  status: "created" | "enrolled" | "already" | "error";
  password?: string;
  error?: string;
};

/**
 * Add many students at once (pasted from Excel). New emails get an account
 * with a generated password (returned once); existing student accounts are
 * just enrolled. Each row is handled on its own: one bad row doesn't stop the rest.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id: classId } = await context.params;
  if (!user || user.role !== "teacher" || !(await assertTeacherOwnsClass(user.id, classId))) {
    return NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: `Danh sách cần từ 1 đến ${MAX_ROWS} học sinh mỗi lần.` },
      { status: 400 }
    );
  }

  const classAssignments = await queryAll<{ id: string; title: string; template_doc_url: string; make_copy_per_student: number }>(
    `SELECT ${LATE_JOIN_ASSIGNMENT_COLUMNS} FROM assignments WHERE class_id = ? AND student_id IS NULL`,
    [classId]
  );
  const results: RowResult[] = [];
  const seen = new Set<string>();

  for (const row of parsed.data.students) {
    const name = row.name.trim().replace(/\s+/g, " ");
    const email = row.email.trim().toLowerCase();
    const base = { name, email };
    if (name.length < 2) {
      results.push({ ...base, status: "error", error: "Thiếu họ tên" });
      continue;
    }
    if (!emailOk.safeParse(email).success) {
      results.push({ ...base, status: "error", error: "Email không hợp lệ" });
      continue;
    }
    if (seen.has(email)) {
      results.push({ ...base, status: "error", error: "Trùng email trong danh sách" });
      continue;
    }
    seen.add(email);

    try {
      const now = new Date().toISOString();
      const existing = await queryOne<{ id: string; role: string }>(
        "SELECT id, role FROM users WHERE lower(email) = ?",
        [email]
      );
      if (existing && existing.role !== "student") {
        results.push({ ...base, status: "error", error: "Email của giáo viên" });
        continue;
      }
      let studentId = existing?.id;
      let password: string | undefined;
      if (!studentId) {
        studentId = `stu-${crypto.randomUUID().slice(0, 8)}`;
        password = isDemoMode() ? "demo1234" : generatePassword();
        await execute(
          "INSERT INTO users (id, email, name, role, password_hash, avatar_color, created_at) VALUES (?, ?, ?, 'student', ?, ?, ?)",
          [
            studentId,
            email,
            name,
            hashPassword(password),
            COLORS[Math.floor(Math.random() * COLORS.length)],
            now,
          ]
        );
      }
      const wasEnrolled = existing
        ? await queryOne(
            "SELECT id FROM class_enrollments WHERE class_id = ? AND student_id = ?",
            [classId, studentId]
          )
        : null;
      await execute(
        "INSERT INTO class_enrollments (id, class_id, student_id, target_band, joined_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (class_id, student_id) DO NOTHING",
        [`enr-${crypto.randomUUID().slice(0, 8)}`, classId, studentId, row.targetBand?.trim() || null, now]
      );
      for (const a of classAssignments) {
        await execute(
          "INSERT INTO student_assignments (id, assignment_id, student_id, class_id, status, student_doc_url, updated_at) VALUES (?, ?, ?, ?, 'not_submitted', ?, ?) ON CONFLICT (assignment_id, student_id) DO NOTHING",
          [`sa-${crypto.randomUUID().slice(0, 8)}`, a.id, studentId, classId, lateJoinDocUrl(a, name), now]
        );
      }
      results.push({
        ...base,
        status: password ? "created" : wasEnrolled ? "already" : "enrolled",
        password,
      });
    } catch {
      results.push({ ...base, status: "error", error: "Lỗi khi lưu" });
    }
  }

  return NextResponse.json({ results }, { status: 201 });
}
