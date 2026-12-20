import { z } from "zod";
import { listThread } from "@/lib/messages";
import { vnDate } from "@/lib/reminders";
import type { SessionUser } from "@/lib/types";
import * as ieltsTestsRoute from "@/app/api/classes/[id]/ielts/tests/route";
import * as classRoute from "@/app/api/classes/[id]/route";
import * as strengthsRoute from "@/app/api/classes/[id]/strengths/route";
import * as studentRoute from "@/app/api/classes/[id]/students/[studentId]/route";
import * as classesRoute from "@/app/api/classes/route";
import * as curriculumRoute from "@/app/api/curriculums/[id]/route";
import * as curriculumsRoute from "@/app/api/curriculums/route";
import * as threadsRoute from "@/app/api/messages/threads/route";
import * as submissionRoute from "@/app/api/student-assignments/[id]/route";
import * as todayRoute from "@/app/api/teacher/today/route";
import {
  call,
  clip,
  day,
  feedbackView,
  findClass,
  findStudents,
  scoreText,
  type Json,
} from "./shared";
import { classArg, saArg, type DefineTool } from "./define";

const READ = { readOnlyHint: true, openWorldHint: false };

export function readTools(tool: DefineTool, user: SessionUser, origin: string) {
  tool(
    "today",
    {
      title: "Việc hôm nay",
      description:
        "Việc cần làm hôm nay ở mọi lớp: bài chờ chấm, bài đến hạn hôm nay, bài quá hạn chưa nộp (30 ngày gần đây), số tin nhắn chưa đọc.",
      input: {},
      annotations: READ,
    },
    async () => {
      const d = await call(todayRoute.GET);
      const row = (r: Json) => ({
        student_assignment: r.saId,
        student: r.studentName,
        class: r.className,
        title: r.title,
        skill: r.skill,
        status: r.status,
        due: r.due,
        submitted_at: r.submittedAt,
      });
      return {
        today: d.today,
        waiting_to_mark: d.waiting.map(row),
        due_today: d.dueToday.map(row),
        late: d.late.map(row),
        unread_messages: d.unread,
      };
    }
  );

  tool(
    "list_classes",
    {
      title: "Danh sách lớp",
      description:
        "Mọi lớp: sĩ số, tiến độ giáo trình, buổi dạy gần nhất, buổi kế tiếp, số bài chờ chấm.",
      input: {},
      annotations: READ,
    },
    async () => {
      const { classes } = await call(classesRoute.GET);
      return classes.map((c: Json) => ({
        id: c.id,
        name: c.name,
        target_band: c.target_band,
        schedule: c.schedule_label,
        students: c.student_count,
        curriculum: c.curriculum_name,
        lessons_taught: `${c.taught_lessons}/${c.total_lessons}`,
        reading_listening_taught: c.rl_total_lessons
          ? `${c.rl_taught_lessons}/${c.rl_total_lessons}`
          : null,
        last_lesson: c.lastTaught && { title: c.lastTaught.title, date: c.lastTaught.taught_date },
        next_lesson: c.nextLesson && { title: c.nextLesson.title },
        waiting_to_mark: c.pending_action_count,
      }));
    }
  );

  tool(
    "get_class",
    {
      title: "Xem một lớp",
      description:
        "Một lớp: học sinh (kèm số bài theo trạng thái), các bài đã giao kèm ai chưa nộp, việc cần ôn lại. Muốn xem từng buổi học thì dùng list_lessons.",
      input: {
        class: classArg,
        assignments: z
          .number()
          .int()
          .min(1)
          .max(100)
          .default(15)
          .describe("Số bài tập mới nhất cần xem"),
      },
      annotations: READ,
    },
    async (a) => {
      const cls = await findClass(user, a.class);
      const d = await call(classRoute.GET, { params: { id: cls.id } });
      const rows = new Map<string, Json[]>();
      for (const r of d.trackingRows as Json[]) {
        const list = rows.get(r.assignment_id) ?? [];
        list.push(r);
        rows.set(r.assignment_id, list);
      }
      return {
        id: cls.id,
        name: cls.name,
        target_band: d.classInfo.target_band,
        schedule: d.classInfo.schedule_label,
        curriculum: d.classInfo.curriculum_name,
        reading_listening_curriculum: d.classInfo.rl_curriculum_name,
        linked_to_ielts_app: Boolean(d.classInfo.ielts_class_code),
        last_lesson: d.lastTaughtLesson && {
          id: d.lastTaughtLesson.id,
          title: d.lastTaughtLesson.title,
          date: d.lastTaughtLesson.taught_date,
        },
        next_lesson: d.nextLesson && { id: d.nextLesson.id, title: d.nextLesson.title },
        to_review: d.reviewItems.map((l: Json) => ({
          lesson: l.id,
          title: l.title,
          note: l.review_needed_note,
          needs_scheduling: Boolean(l.review_needs_scheduling),
        })),
        students: d.students.map((s: Json) => ({
          id: s.id,
          name: s.name,
          target_band: s.target_band,
          pending_feedback: s.pending_feedback_count,
          pending_recheck: s.pending_recheck_count,
          revision_requested: s.revision_requested_count,
          completed: s.completed_count,
        })),
        assignments_total: d.assignments.length,
        assignments: d.assignments.slice(0, a.assignments).map((x: Json) => {
          const all = rows.get(x.id) ?? [];
          const who = (status: string) =>
            all
              .filter((r) => r.status === status)
              .map((r) => ({
                student: r.student_name,
                student_assignment: r.student_assignment_id,
              }));
          return {
            id: x.id,
            title: x.title,
            skill: x.skill,
            part_or_task: x.part_or_task,
            lesson: x.lesson_title,
            due: day(x.due_date),
            given_on: vnDate(new Date(x.created_at)),
            given_to: all.length,
            not_submitted: who("not_submitted"),
            pending_feedback: who("pending_feedback"),
            revision_requested: who("revision_requested"),
            pending_recheck: who("pending_recheck"),
            completed: who("completed"),
          };
        }),
      };
    }
  );

  tool(
    "list_lessons",
    {
      title: "Các buổi học của lớp",
      description:
        "Buổi học trong giáo trình của lớp: trạng thái dạy, ngày dạy, mục tiêu, gợi ý bài tập, ghi chú riêng. Mặc định lấy các buổi quanh chỗ đang dạy.",
      input: {
        class: classArg,
        track: z
          .enum(["writing_speaking", "reading_listening"])
          .default("writing_speaking")
          .describe("Giáo trình nào của lớp"),
        all: z.boolean().default(false).describe("true = lấy hết các buổi"),
      },
      annotations: READ,
    },
    async (a) => {
      const cls = await findClass(user, a.class);
      const d = await call(classRoute.GET, { params: { id: cls.id } });
      const rl = a.track === "reading_listening";
      const perWeek = rl ? Math.max(1, Number(d.classInfo.rl_lessons_per_week) || 2) : 2;
      const lessons: Json[] = rl ? d.rlLessons : d.lessons;
      const next = lessons.findIndex((l) => l.status !== "taught");
      const at = next < 0 ? lessons.length : next;
      const shown = a.all ? lessons : lessons.slice(Math.max(0, at - 4), at + 6);
      return {
        class: cls.name,
        total: lessons.length,
        taught: lessons.filter((l) => l.status === "taught").length,
        lessons: shown.map((l) => ({
          id: l.id,
          week: Math.ceil(Number(l.order_index) / perWeek),
          number: l.order_index,
          title: l.title,
          skill: l.skill,
          status: l.status,
          taught_date: l.taught_date,
          objectives: l.objectives,
          homework_suggestion: l.homework_suggestion,
          materials: l.materials_url || null,
          private_note: l.teacher_private_note || null,
          review_note: l.review_needed_note || null,
        })),
      };
    }
  );

  tool(
    "get_student",
    {
      title: "Hồ sơ một học sinh",
      description:
        "Quá trình học của một em trong lớp: mọi bài đã giao, trạng thái, điểm, nhận xét đã gửi gần nhất và mục tiêu hiện tại của từng kỹ năng.",
      input: { class: classArg, student: z.string().min(1).describe("Tên hoặc id học sinh") },
      annotations: READ,
    },
    async (a) => {
      const cls = await findClass(user, a.class);
      const [s] = await findStudents(cls.id, [a.student]);
      const d = await call(studentRoute.GET, { params: { id: cls.id, studentId: s.id } });
      const item = (i: Json) => {
        const sent = ((i.feedbacks ?? []) as Json[]).filter((f) => f.status === "sent").at(-1);
        return {
          student_assignment: i.student_assignment_id,
          title: i.title,
          part_or_task: i.part_or_task,
          skill: i.skill,
          status: i.status,
          due: day(i.due_date),
          versions: i.versions?.length,
          score: scoreText(i),
          latest_feedback: sent && {
            scores: sent.criteria_scores,
            strengths: clip(sent.strengths, 400),
            areas_to_improve: clip(sent.areas_to_improve, 400),
          },
        };
      };
      return {
        id: s.id,
        name: s.name,
        class: cls.name,
        target_band: d.student.target_band ?? d.classInfo.target_band,
        joined: day(d.student.joined_at),
        speaking_goal: d.speaking.currentGoal?.goal ?? null,
        writing_goal: d.writing.currentGoal?.goal ?? null,
        speaking: d.speaking.history.map(item),
        writing: d.writing.history.map(item),
        reading_listening: d.readingListening.map(item),
      };
    }
  );

  tool(
    "get_submission",
    {
      title: "Đọc bài nộp",
      description:
        "Một bài của một em: đề bài, nội dung từng lần nộp (chữ hoặc link Google Docs), nhận xét đã gửi và bản nháp đang có.",
      input: { student_assignment: saArg },
      annotations: READ,
    },
    async (a) => {
      const d = await call(submissionRoute.GET, { params: { id: a.student_assignment } });
      const t = d.detail;
      return {
        student_assignment: t.id,
        student: t.student_name,
        class: t.class_name,
        target_band: t.student_target_band ?? t.class_target_band,
        title: t.title,
        skill: t.skill,
        part_or_task: t.part_or_task,
        prompt: t.prompt,
        due: day(t.due_date),
        status: t.status,
        score: scoreText(t),
        current_goal: d.latestSkillGoal?.next_action_goal ?? null,
        versions: d.versions.map((v: Json) => ({
          version: v.version_number,
          submitted_at: v.submitted_at,
          text: clip(v.content_text, 30000),
          link: v.external_url || null,
          audio: v.audio_original_name ?? null,
        })),
        feedbacks: d.feedbacks.map(feedbackView),
        open_on_web: `${origin}/teacher/grading/${t.id}`,
      };
    }
  );

  tool(
    "class_strengths",
    {
      title: "Mạnh/yếu của lớp",
      description:
        "Lớp và từng em đang yếu dạng câu nào (Reading/Listening), band Writing/Speaking gần đây, và những em cần chú ý.",
      input: {
        class: classArg,
        weeks: z.enum(["4", "8", "52"]).default("4").describe("Nhìn lại mấy tuần"),
      },
      annotations: READ,
    },
    async (a) => {
      const cls = await findClass(user, a.class);
      return call(strengthsRoute.GET, { params: { id: cls.id }, query: { weeks: a.weeks } });
    }
  );

  tool(
    "list_message_threads",
    {
      title: "Tin nhắn của lớp",
      description:
        "Các cuộc trò chuyện với học sinh trong một lớp: tin cuối và số tin chưa đọc.",
      input: { class: classArg },
      annotations: READ,
    },
    async (a) => {
      const cls = await findClass(user, a.class);
      const d = await call(threadsRoute.GET, { query: { classId: cls.id } });
      return {
        class: cls.name,
        last_announcement: d.announcement,
        students: d.students.map((s: Json) => ({
          id: s.id,
          name: s.name,
          unread: s.unread,
          last_message: s.lastBody,
          last_at: s.lastAt,
          last_from: s.lastAt ? (s.lastFromStudent ? "student" : "teacher") : null,
        })),
      };
    }
  );

  tool(
    "read_messages",
    {
      title: "Đọc tin nhắn",
      description:
        "Đọc cuộc trò chuyện với một em, hoặc thông báo chung của lớp nếu không ghi tên em nào. Không đánh dấu là đã đọc.",
      input: {
        class: classArg,
        student: z
          .string()
          .optional()
          .describe("Tên hoặc id học sinh; bỏ trống = thông báo chung"),
        limit: z.number().int().min(1).max(200).default(30),
      },
      annotations: READ,
    },
    async (a) => {
      const cls = await findClass(user, a.class);
      const s = a.student ? (await findStudents(cls.id, [a.student]))[0] : null;
      // Not the route: opening a thread there marks it read, and the teacher hasn't read it.
      const rows = await listThread(cls.id, { studentId: s?.id ?? null, includeClass: false });
      return {
        class: cls.name,
        with: s?.name ?? "cả lớp",
        messages: rows.slice(-a.limit).map((m) => ({
          from: m.sender_name,
          role: m.sender_role,
          at: m.created_at,
          text: m.body,
          file: m.file_name,
        })),
      };
    }
  );

  tool(
    "list_curriculums",
    {
      title: "Giáo trình",
      description: "Danh sách giáo trình; ghi id để xem từng buổi của một giáo trình.",
      input: { curriculum: z.string().optional().describe("id giáo trình cần xem chi tiết") },
      annotations: READ,
    },
    async (a) => {
      if (a.curriculum) {
        const d = await call(curriculumRoute.GET, { params: { id: a.curriculum } });
        return {
          id: d.curriculum.id,
          name: d.curriculum.name,
          description: d.curriculum.description,
          used_by: d.linkedClasses.map((c: Json) => c.name),
          lessons: d.lessons.map((l: Json) => ({
            number: l.order_index,
            title: l.title,
            skill: l.skill,
            objectives: l.objectives,
            homework_suggestion: l.homework_suggestion,
            materials: l.materials_url || null,
          })),
        };
      }
      const { curriculums } = await call(curriculumsRoute.GET);
      return curriculums.map((c: Json) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        kind: c.track === "rl" ? "reading_listening" : "writing_speaking",
        lessons: c.lesson_count,
        classes: c.class_count,
      }));
    }
  );

  tool(
    "list_ielts_tests",
    {
      title: "Đề Reading/Listening",
      description:
        "Các đề trên app luyện đề IELTS mà lớp này dùng được (lớp phải đã nối với app đó). Giao đề từ app này phải làm trên web.",
      input: { class: classArg },
      annotations: READ,
    },
    async (a) => {
      const cls = await findClass(user, a.class);
      return (await call(ieltsTestsRoute.GET, { params: { id: cls.id } })).tests;
    }
  );
}
