import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";

const createClassSchema = z.object({
  name: z.string().min(2),
  curriculumId: z.string().nullable().optional(),
  targetBand: z.string().nullable().optional(),
  scheduleLabel: z.string().default(""),
});

export async function GET() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  const classes = await queryAll<Record<string, unknown>>(
    `SELECT c.*, cur.name as curriculum_name, cur.is_demo as curriculum_is_demo,
            (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) as student_count,
            (SELECT COUNT(*) FROM class_lessons cl WHERE cl.class_id = c.id AND cl.track = 'ws') as total_lessons,
            (SELECT COUNT(*) FROM class_lessons cl WHERE cl.class_id = c.id AND cl.track = 'ws' AND cl.status = 'taught') as taught_lessons,
            (SELECT COUNT(*) FROM class_lessons cl WHERE cl.class_id = c.id AND cl.track = 'rl') as rl_total_lessons,
            (SELECT COUNT(*) FROM class_lessons cl WHERE cl.class_id = c.id AND cl.track = 'rl' AND cl.status = 'taught') as rl_taught_lessons,
            (SELECT COUNT(*) FROM class_lessons cl WHERE cl.class_id = c.id AND (length(trim(cl.review_needed_note)) > 0 OR cl.review_needs_scheduling = 1)) as review_count,
            (SELECT COUNT(*) FROM student_assignments sa WHERE sa.class_id = c.id AND sa.status IN ('pending_feedback', 'pending_recheck')) as pending_action_count
     FROM classes c
     LEFT JOIN curriculums cur ON cur.id = c.curriculum_id
     WHERE EXISTS (SELECT 1 FROM users tu WHERE tu.id = ? AND tu.role = 'teacher' AND tu.disabled = 0)
     ORDER BY c.created_at DESC`,
    [user.id]
  );

  const enriched = await Promise.all(
    classes.map(async (cls) => {
      const lastTaught = await queryOne(
        `SELECT id, order_index, title, status, taught_date
         FROM class_lessons
         WHERE class_id = ? AND track = 'ws' AND status IN ('taught', 'partially_taught')
         ORDER BY order_index DESC
         LIMIT 1`,
        [cls.id as string]
      );

      const nextLesson = await queryOne(
        `SELECT id, order_index, title, status
         FROM class_lessons
         WHERE class_id = ? AND track = 'ws' AND status IN ('partially_taught', 'not_taught')
         ORDER BY CASE WHEN status = 'partially_taught' THEN 0 ELSE 1 END, order_index ASC
         LIMIT 1`,
        [cls.id as string]
      );

      return {
        ...cls,
        lastTaught: lastTaught ?? null,
        nextLesson: nextLesson ?? null,
      };
    })
  );

  return NextResponse.json({ classes: enriched });
}

export async function POST(req: Request) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json(
      { error: "Chỉ giáo viên mới được tạo lớp." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const parsed = createClassSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Vui lòng nhập tên lớp hợp lệ." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const classId = `class-${crypto.randomUUID().slice(0, 8)}`;
  const inviteCode = `DAT-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const curriculumId = parsed.data.curriculumId || null;
  if (curriculumId) {
    const owned = await queryOne(
      "SELECT id FROM curriculums WHERE id = ? AND track = 'ws' AND EXISTS (SELECT 1 FROM users tu WHERE tu.id = ? AND tu.role = 'teacher' AND tu.disabled = 0)",
      [curriculumId, user.id]
    );
    if (!owned) {
      return NextResponse.json(
        {
          error:
            "Curriculum không tồn tại hoặc không thuộc quyền quản lý của bạn.",
        },
        { status: 404 }
      );
    }
  }

  await execute(
    `INSERT INTO classes (id, teacher_id, curriculum_id, name, target_band, schedule_label, invite_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      classId,
      user.id,
      curriculumId,
      parsed.data.name.trim(),
      parsed.data.targetBand?.trim() || "6.5",
      parsed.data.scheduleLabel.trim(),
      inviteCode,
      now,
    ]
  );

  if (curriculumId) {
    const tplLessons = await queryAll<{
      id: string;
      order_index: number;
      title: string;
      skill: string;
      objectives: string;
      homework_suggestion: string;
      materials_url: string;
      materials_label: string;
    }>(
      "SELECT * FROM curriculum_lessons WHERE curriculum_id = ? ORDER BY order_index ASC",
      [curriculumId]
    );

    for (const l of tplLessons) {
      await execute(
        `INSERT INTO class_lessons
         (id, class_id, curriculum_lesson_id, order_index, title, skill, objectives, homework_suggestion, materials_url, materials_label,
          status, taught_date, teacher_private_note, review_needed_note, review_target_lesson_id, review_needs_scheduling, history_locked, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_taught', NULL, '', '', NULL, 0, 0, ?)`,
        [
          `cl-${crypto.randomUUID().slice(0, 8)}`,
          classId,
          l.id,
          l.order_index,
          l.title,
          l.skill,
          l.objectives,
          l.homework_suggestion,
          l.materials_url,
          l.materials_label,
          now,
        ]
      );
    }
  }

  return NextResponse.json({ id: classId, inviteCode }, { status: 201 });
}
