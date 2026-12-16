import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { execute, queryAll } from "@/lib/db";

const lessonInputSchema = z.object({
  title: z.string().min(1),
  skill: z.enum(["speaking", "writing", "mixed", "reading", "listening"]).default("mixed"),
  objectives: z.string().default(""),
  homeworkSuggestion: z.string().default(""),
  materialsUrl: z.string().default(""),
  materialsLabel: z.string().default(""),
});

const createCurriculumSchema = z.object({
  name: z.string().min(2),
  description: z.string().default(""),
  sourceType: z.enum(["manual", "csv", "paste", "document", "demo"]).default("manual"),
  lessons: z.array(lessonInputSchema).min(1),
  // 'ws' = Writing/Speaking (main), 'rl' = Reading/Listening (runs alongside in a class)
  track: z.enum(["ws", "rl"]).default("ws"),
  lessonsPerWeek: z.number().int().min(1).max(4).default(2),
});

export async function GET() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  const curriculums = await queryAll(
    `SELECT c.*,
            (SELECT COUNT(*) FROM curriculum_lessons cl WHERE cl.curriculum_id = c.id) as lesson_count,
            (SELECT COUNT(*) FROM classes cls WHERE cls.curriculum_id = c.id OR cls.rl_curriculum_id = c.id) as class_count
     FROM curriculums c
     WHERE EXISTS (SELECT 1 FROM users tu WHERE tu.id = ? AND tu.role = 'teacher' AND tu.disabled = 0)
     ORDER BY c.created_at DESC`,
    [user.id]
  );

  return NextResponse.json({ curriculums });
}

export async function POST(req: Request) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json(
      { error: "Chỉ giáo viên được tạo curriculum." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const parsed = createCurriculumSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dữ liệu curriculum chưa hợp lệ. Cần tên và ít nhất 1 buổi học." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const id = `curr-${crypto.randomUUID().slice(0, 8)}`;

  await execute(
    `INSERT INTO curriculums (id, teacher_id, name, description, is_demo, source_type, created_at, updated_at, track, lessons_per_week)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    [
      id,
      user.id,
      parsed.data.name.trim(),
      parsed.data.description.trim(),
      parsed.data.sourceType,
      now,
      now,
      parsed.data.track,
      parsed.data.lessonsPerWeek,
    ]
  );

  for (let idx = 0; idx < parsed.data.lessons.length; idx++) {
    const l = parsed.data.lessons[idx];
    await execute(
      `INSERT INTO curriculum_lessons
       (id, curriculum_id, order_index, title, skill, objectives, homework_suggestion, materials_url, materials_label, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `cl-tpl-${crypto.randomUUID().slice(0, 8)}`,
        id,
        idx + 1,
        l.title.trim(),
        l.skill,
        l.objectives.trim(),
        l.homeworkSuggestion.trim(),
        l.materialsUrl.trim(),
        l.materialsLabel.trim(),
        now,
        now,
      ]
    );
  }

  return NextResponse.json({ id }, { status: 201 });
}
