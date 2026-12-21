import { queryAll } from "@/lib/db";
import { notifyUsers } from "@/lib/push";
import { createSets } from "@/lib/vocab/server";
import { readJson, vocabRoute } from "@/lib/vocab/route-helpers";

export async function POST(req: Request) {
  return vocabRoute(async (user) => {
    const body = await readJson(req);
    const result = await createSets(user, body);
    if (user.role === "teacher" && body.notify !== false) {
      // Tell the students of each class that a new word set is waiting.
      for (const setId of result.ids) {
        const rows = await queryAll<{ student_id: string; title: string; class_id: string }>(
          `SELECT e.student_id, s.title, s.class_id FROM vocab_sets s
           JOIN class_enrollments e ON e.class_id = s.class_id WHERE s.id = ?`,
          [setId]
        );
        if (rows.length === 0) continue;
        notifyUsers(
          rows.map((r) => r.student_id),
          {
            title: "Bộ từ mới đã lên!",
            body: `${rows[0].title} — vào Đua từ vựng học ngay nhé.`,
            url: `/student/tu-vung?class=${encodeURIComponent(rows[0].class_id)}`,
            tag: `vocab-${setId}`,
          }
        );
      }
    }
    return result;
  });
}
