import { z } from "zod";
import { CLASS_THREAD, MAX_MESSAGE_LENGTH } from "@/lib/messages";
import { formatDueVi, vnDate } from "@/lib/reminders";
import {
  PART_OPTIONS,
  SPEAKING_CRITERIA,
  WRITING_CRITERIA,
  rlScoreOf,
  type SessionUser,
} from "@/lib/types";
import * as assignmentRoute from "@/app/api/assignments/[id]/route";
import * as classAssignmentsRoute from "@/app/api/classes/[id]/assignments/route";
import * as lessonRoute from "@/app/api/classes/[id]/lessons/[lessonId]/route";
import * as classRoute from "@/app/api/classes/[id]/route";
import * as curriculumsRoute from "@/app/api/curriculums/route";
import * as messagesRoute from "@/app/api/messages/route";
import * as feedbackRoute from "@/app/api/student-assignments/[id]/feedback/route";
import * as submissionRoute from "@/app/api/student-assignments/[id]/route";
import { call, feedbackView, findClass, findStudents, realDate, ToolError, type Json } from "./shared";
import { classArg, dateArg, saArg, type DefineTool } from "./define";

/** Adds or changes something only the teachers see. */
const EDIT = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
/** Reaches students; cannot be taken back quietly. */
const SEND = { readOnlyHint: false, destructiveHint: true, openWorldHint: true };

export function writeTools(tool: DefineTool, user: SessionUser, origin: string) {
  // ---------- only teachers see these ----------

  tool(
    "save_feedback_draft",
    {
      title: "Lưu nháp nhận xét",
      description:
        "Lưu bản nháp chấm bài. Học sinh CHƯA thấy; thầy cô xem và sửa được ở trang chấm bài. Nếu đang có bản nháp thì chỉ thay những mục được ghi, và trả lại nội dung cũ của các mục đó. Writing chấm TR, CC, LR, GRA; Speaking chấm FC, LR, GRA, P; Reading/Listening ghi số câu đúng.",
      input: {
        student_assignment: saArg,
        strengths: z.string().max(10000).optional().describe("Điểm làm tốt"),
        areas_to_improve: z.string().max(10000).optional().describe("Điểm cần cải thiện"),
        next_action_goal: z
          .string()
          .max(2000)
          .optional()
          .describe("Một mục tiêu cụ thể cho bài sau"),
        band_scores: z
          .record(z.string(), z.number().min(0).max(9).multipleOf(0.5))
          .optional()
          .describe('Band từng tiêu chí, ví dụ {"TR": 6, "CC": 6.5}'),
        correct: z.number().int().min(0).optional().describe("Reading/Listening: số câu đúng"),
        total: z.number().int().min(1).max(500).optional().describe("Reading/Listening: tổng số câu"),
        notes_on_quotes: z
          .array(
            z.object({
              quote: z.string().min(1).describe("Trích đúng nguyên văn bài của em"),
              note: z.string(),
            })
          )
          .max(60)
          .optional()
          .describe("Ghi chú gắn vào từng câu trong bài viết"),
        require_revision: z
          .boolean()
          .optional()
          .describe(
            "Yêu cầu em nộp bản sửa. Mặc định: có với Writing/Speaking, không với Reading/Listening"
          ),
        recheck_outcome: z
          .enum(["improved", "needs_more_practice"])
          .optional()
          .describe("Chỉ dùng khi kiểm tra lại bản sửa (pending_recheck)"),
        teacher_private_note: z
          .string()
          .max(5000)
          .optional()
          .describe("Ghi chú riêng, học sinh không bao giờ thấy"),
      },
      annotations: EDIT,
    },
    async (a) => {
      const params = { id: a.student_assignment };
      const d = await call(submissionRoute.GET, { params });
      const t = d.detail;
      const latest = (d.versions as Json[]).at(-1);
      if (!latest) {
        throw new ToolError(`${t.student_name} chưa nộp bài này nên chưa có gì để chấm.`);
      }
      const rl = t.skill === "reading" || t.skill === "listening";

      const allowed: string[] = rl
        ? []
        : (t.skill === "speaking" ? SPEAKING_CRITERIA : WRITING_CRITERIA).map((c) => c.key);
      const wrong = Object.keys(a.band_scores ?? {}).filter((k) => !allowed.includes(k));
      if (wrong.length > 0) {
        throw new ToolError(
          rl
            ? "Bài Reading/Listening chấm bằng correct và total, không dùng band_scores."
            : `Bài ${t.skill} chỉ có tiêu chí ${allowed.join(", ")} (không có ${wrong.join(", ")}).`
        );
      }
      const hasCount = a.correct !== undefined || a.total !== undefined;
      if (hasCount && !rl) throw new ToolError("correct/total chỉ dùng cho Reading/Listening.");
      if (hasCount && t.ielts_test_id) {
        throw new ToolError("Bài này làm trên app IELTS, điểm tự lấy về nên không nhập tay.");
      }
      if (hasCount && (a.correct === undefined || a.total === undefined)) {
        throw new ToolError("Cần ghi cả correct và total.");
      }
      if (a.recheck_outcome && t.status !== "pending_recheck") {
        throw new ToolError("recheck_outcome chỉ dùng khi em đã nộp bản sửa và đang chờ kiểm tra lại.");
      }
      // Work handed in as a Docs link has no text here to compare with.
      const text: string = latest.content_text || "";
      const missing = text
        ? (a.notes_on_quotes ?? []).filter((n) => !text.includes(n.quote))
        : [];
      if (missing.length > 0) {
        throw new ToolError(
          `Không thấy nguyên văn trong bài của em: ${missing.map((m) => `"${m.quote}"`).join("; ")}.`
        );
      }

      const old = (d.feedbacks as Json[]).filter((f) => f.status === "draft").at(-1);
      const saved = await call(feedbackRoute.POST, {
        params,
        body: {
          feedbackId: old?.id,
          submissionVersionId: latest.id,
          status: "draft",
          strengths: a.strengths ?? old?.strengths ?? "",
          areasToImprove: a.areas_to_improve ?? old?.areas_to_improve ?? "",
          nextActionGoal: a.next_action_goal ?? old?.next_action_goal ?? "",
          anchors: a.notes_on_quotes
            ? a.notes_on_quotes.map((n) => ({ type: "quote", ref: n.quote, note: n.note }))
            : (old?.anchors ?? []),
          criteriaScores: rl
            ? null
            : a.band_scores
              ? { ...old?.criteria_scores, ...a.band_scores }
              : (old?.criteria_scores ?? null),
          rlScore: hasCount
            ? { correct: a.correct, total: a.total }
            : rlScoreOf(old?.criteria_scores),
          requireRevision: a.require_revision ?? (old ? Boolean(old.require_revision) : !rl),
          recheckOutcome: a.recheck_outcome ?? old?.recheck_outcome ?? null,
          teacherPrivateNote: a.teacher_private_note ?? old?.teacher_private_note ?? "",
        },
      });

      const after = await call(submissionRoute.GET, { params });
      const draft = (after.feedbacks as Json[]).find((f) => f.id === saved.id)!;
      // The teacher may have typed the old draft: hand back whatever was written over.
      const replaced: Json = {};
      for (const k of [
        "strengths",
        "areas_to_improve",
        "next_action_goal",
        "teacher_private_note",
      ] as const) {
        if (old?.[k] && old[k] !== draft[k]) replaced[k] = old[k];
      }
      if (a.notes_on_quotes && old?.anchors?.length) replaced.notes_on_quotes = old.anchors;
      if ((a.band_scores || hasCount) && old?.criteria_scores) replaced.scores = old.criteria_scores;
      return {
        saved: "bản nháp, học sinh chưa thấy",
        student: t.student_name,
        title: t.title,
        draft: feedbackView(draft),
        replaced: Object.keys(replaced).length > 0 ? replaced : undefined,
        open_on_web: `${origin}/teacher/grading/${t.id}`,
      };
    }
  );

  tool(
    "update_lesson",
    {
      title: "Cập nhật buổi học",
      description:
        "Đánh dấu buổi đã dạy / dạy một phần / chưa dạy và sửa ghi chú. Mục nào không ghi thì giữ nguyên. Học sinh không nhận thông báo.",
      input: {
        class: classArg,
        lesson: z.string().min(1).describe("id buổi học (lấy từ list_lessons)"),
        status: z.enum(["not_taught", "partially_taught", "taught"]).optional(),
        taught_date: dateArg
          .optional()
          .describe("Ngày dạy; mặc định hôm nay khi vừa đánh dấu đã dạy"),
        private_note: z.string().max(5000).optional().describe("Ghi chú riêng của thầy cô"),
        review_note: z.string().max(5000).optional().describe("Phần cần ôn lại"),
      },
      annotations: EDIT,
    },
    async (a) => {
      const cls = await findClass(user, a.class);
      const d = await call(classRoute.GET, { params: { id: cls.id } });
      const l = ([...d.lessons, ...d.rlLessons] as Json[]).find((x) => x.id === a.lesson);
      if (!l) throw new ToolError("Không có buổi học này trong lớp. Xem id bằng list_lessons.");
      const status = a.status ?? l.status;
      let date: string | null = l.taught_date;
      if (status === "not_taught") date = null;
      else if (a.taught_date) date = realDate(a.taught_date);
      else if (!date && l.status === "not_taught") date = vnDate(new Date());
      const { lesson } = await call(lessonRoute.PATCH, {
        method: "PATCH",
        params: { id: cls.id, lessonId: l.id },
        body: {
          status,
          taughtDate: date,
          teacherPrivateNote: a.private_note ?? l.teacher_private_note,
          reviewNeededNote: a.review_note ?? l.review_needed_note,
          reviewTargetLessonId: l.review_target_lesson_id,
          reviewNeedsScheduling: Boolean(l.review_needs_scheduling),
        },
      });
      const view = (x: Json) => ({
        status: x.status,
        taught_date: x.taught_date,
        private_note: x.teacher_private_note,
        review_note: x.review_needed_note,
      });
      return { class: cls.name, lesson: lesson.title, before: view(l), after: view(lesson) };
    }
  );

  tool(
    "create_curriculum",
    {
      title: "Tạo giáo trình",
      description:
        "Tạo một giáo trình mới với danh sách buổi học. Chưa gắn vào lớp nào; thầy cô chọn giáo trình cho lớp trên web.",
      input: {
        name: z.string().min(2).max(200),
        description: z.string().max(2000).default(""),
        kind: z.enum(["writing_speaking", "reading_listening"]).default("writing_speaking"),
        lessons_per_week: z.number().int().min(1).max(4).default(2),
        lessons: z
          .array(
            z.object({
              title: z.string().min(1).max(300),
              skill: z.enum(["speaking", "writing", "mixed", "reading", "listening"]),
              objectives: z.string().max(3000).default(""),
              homework_suggestion: z.string().max(3000).default(""),
            })
          )
          .min(1)
          .max(150),
      },
      annotations: EDIT,
    },
    async (a) => {
      const { id } = await call(curriculumsRoute.POST, {
        body: {
          name: a.name,
          description: a.description,
          track: a.kind === "reading_listening" ? "rl" : "ws",
          lessonsPerWeek: a.lessons_per_week,
          lessons: a.lessons.map((l) => ({
            title: l.title,
            skill: l.skill,
            objectives: l.objectives,
            homeworkSuggestion: l.homework_suggestion,
          })),
        },
      });
      return {
        id,
        name: a.name,
        lessons: a.lessons.length,
        open_on_web: `${origin}/teacher/curriculums`,
      };
    }
  );

  // ---------- these reach students ----------

  tool(
    "send_feedback",
    {
      title: "Gửi nhận xét cho học sinh",
      description:
        "Gửi ĐÚNG bản nháp đang lưu cho học sinh và báo vào điện thoại em. Không thu hồi được. Chỉ gọi khi thầy cô đã xem bản nháp và đồng ý.",
      input: {
        student_assignment: saArg,
        feedback_id: z.string().min(1).describe('Mã bản nháp, dạng "fb-…"'),
      },
      annotations: SEND,
    },
    async (a) => {
      const params = { id: a.student_assignment };
      const d = await call(submissionRoute.GET, { params });
      const draft = (d.feedbacks as Json[]).find((f) => f.id === a.feedback_id);
      if (!draft) throw new ToolError("Không tìm thấy bản nháp này trong bài của em.");
      if (draft.status !== "draft") throw new ToolError("Nhận xét này đã được gửi trước đó.");
      const latest = (d.versions as Json[]).at(-1);
      if (!latest || draft.submission_version_id !== latest.id) {
        throw new ToolError(
          "Bản nháp này không viết cho lần nộp mới nhất của em. Đọc lại bài rồi lưu lại bản nháp trước khi gửi."
        );
      }
      const rl = rlScoreOf(draft.criteria_scores);
      const r = await call(feedbackRoute.POST, {
        params,
        body: {
          feedbackId: draft.id,
          submissionVersionId: draft.submission_version_id,
          status: "sent",
          strengths: draft.strengths,
          areasToImprove: draft.areas_to_improve,
          nextActionGoal: draft.next_action_goal,
          anchors: draft.anchors,
          criteriaScores: rl ? null : draft.criteria_scores,
          rlScore: rl,
          requireRevision: Boolean(draft.require_revision),
          recheckOutcome: draft.recheck_outcome,
          teacherPrivateNote: draft.teacher_private_note,
          existingFeedbackFileId: draft.feedback_file_id,
        },
      });
      return {
        sent_to: d.detail.student_name,
        title: d.detail.title,
        status_now: r.assignmentStatus,
      };
    }
  );

  tool(
    "create_assignment",
    {
      title: "Giao bài tập",
      description:
        "Giao bài mới cho cả lớp hoặc vài em, và báo vào điện thoại các em. Xóa bài giao nhầm phải làm trên web, nên cho thầy cô xem đề, hạn nộp và người nhận trước. part_or_task: Speaking = Part 1/2/3; Writing = Task 1/2; Reading = Passage 1/2/3, Full test, Bài luyện; Listening = Part 1/2/3/4, Full test, Bài luyện.",
      input: {
        class: classArg,
        title: z.string().min(2).max(200),
        prompt: z.string().min(3).max(8000).describe("Đề bài và hướng dẫn cho học sinh"),
        skill: z.enum(["speaking", "writing", "reading", "listening"]),
        part_or_task: z.string().min(1),
        due_date: dateArg.describe("Hạn nộp"),
        students: z
          .array(z.string().min(1))
          .min(1)
          .max(80)
          .optional()
          .describe("Tên hoặc id các em; bỏ trống = cả lớp"),
        lesson: z
          .string()
          .optional()
          .describe("id buổi học mà bài này thuộc về (từ list_lessons)"),
        google_docs_url: z.string().url().optional().describe("Link Google Docs để học sinh làm bài"),
        copy_per_student: z
          .boolean()
          .default(true)
          .describe("Mỗi em một bản sao Google Docs riêng"),
      },
      annotations: SEND,
    },
    async (a) => {
      const cls = await findClass(user, a.class);
      const parts = PART_OPTIONS[a.skill];
      if (!parts.includes(a.part_or_task)) {
        throw new ToolError(`part_or_task phải là một trong: ${parts.join(", ")}.`);
      }
      if (realDate(a.due_date) < vnDate(new Date())) {
        throw new ToolError(`Hạn nộp ${a.due_date} đã qua.`);
      }
      const targets = a.students ? await findStudents(cls.id, a.students) : null;
      if (a.lesson) {
        const d = await call(classRoute.GET, { params: { id: cls.id } });
        if (![...d.lessons, ...d.rlLessons].some((l: Json) => l.id === a.lesson)) {
          throw new ToolError("Buổi học này không thuộc lớp. Xem id bằng list_lessons.");
        }
      }
      const r = await call(classAssignmentsRoute.POST, {
        params: { id: cls.id },
        body: {
          title: a.title,
          prompt: a.prompt,
          skill: a.skill,
          partOrTask: a.part_or_task,
          dueDate: a.due_date,
          classLessonId: a.lesson ?? null,
          studentIds: targets?.map((s) => s.id),
          templateDocUrl: a.google_docs_url ?? "",
          makeCopyPerStudent: Boolean(a.google_docs_url) && a.copy_per_student,
        },
      });
      return {
        id: r.id,
        class: cls.name,
        given_to: targets ? targets.map((s) => s.name) : `cả lớp (${r.assignedCount} em)`,
        due: formatDueVi(a.due_date),
        open_on_web: `${origin}/teacher/classes/${cls.id}`,
      };
    }
  );

  tool(
    "update_assignment",
    {
      title: "Sửa bài đã giao",
      description:
        "Sửa tiêu đề, đề bài hoặc hạn nộp của bài đã giao. Học sinh thấy bản mới ngay. Mục nào không ghi thì giữ nguyên.",
      input: {
        assignment: z.string().min(1).describe('Mã bài tập, dạng "asg-…"'),
        title: z.string().min(2).max(200).optional(),
        prompt: z.string().min(3).max(8000).optional(),
        due_date: dateArg.optional(),
        notify: z.boolean().default(false).describe("Báo vào điện thoại các em chưa nộp"),
      },
      annotations: SEND,
    },
    async (a) => {
      const params = { id: a.assignment };
      const before = await call(assignmentRoute.GET, { params });
      const prompt = a.prompt ?? before.prompt;
      const r = await call(assignmentRoute.PATCH, {
        method: "PATCH",
        params,
        body: {
          title: a.title ?? before.title,
          prompt,
          dueDate: a.due_date ? realDate(a.due_date) : before.dueDate,
          notify: a.notify,
        },
      });
      return {
        before: { title: before.title, prompt: before.prompt, due: before.dueDate },
        after: { title: r.title, prompt, due: r.dueDate },
        notified: a.notify,
      };
    }
  );

  tool(
    "send_message",
    {
      title: "Nhắn tin cho học sinh",
      description:
        "Gửi tin nhắn dưới tên thầy cô: cho từng em trong danh sách (mỗi em một tin riêng), hoặc thông báo cả lớp. Báo ngay vào điện thoại. Cho thầy cô xem nội dung và người nhận trước.",
      input: {
        class: classArg,
        text: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
        students: z
          .array(z.string().min(1))
          .max(80)
          .optional()
          .describe("Tên hoặc id các em nhận tin riêng"),
        whole_class: z.boolean().default(false).describe("true = thông báo cho cả lớp"),
      },
      annotations: SEND,
    },
    async (a) => {
      const some = Boolean(a.students?.length);
      if (some === a.whole_class) {
        throw new ToolError("Chọn một: ghi students, hoặc whole_class = true.");
      }
      const cls = await findClass(user, a.class);
      // Every name must resolve before the first message goes out.
      const targets = some
        ? await findStudents(cls.id, a.students!)
        : [{ id: CLASS_THREAD, name: "cả lớp" }];
      const sent: string[] = [];
      const failed: string[] = [];
      for (const t of targets) {
        try {
          await call(messagesRoute.POST, { body: { classId: cls.id, thread: t.id, body: a.text } });
          sent.push(t.name);
        } catch (err) {
          console.error("mcp send_message failed", err);
          failed.push(t.name);
        }
      }
      if (sent.length === 0) throw new ToolError("Không gửi được tin nhắn nào.");
      return { class: cls.name, sent_to: sent, failed: failed.length > 0 ? failed : undefined };
    }
  );
}
