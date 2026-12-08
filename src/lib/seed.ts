import path from "node:path";
import { getDb, getPrivateStorageDir } from "./db";
import { hashPassword } from "./auth";
import { generateDemoWavFile } from "./audio-gen";

export function ensureSeeded(): void {
  const db = getDb();
  const existing = db.prepare("SELECT COUNT(*) as cnt FROM users").get() as {
    cnt: number;
  };
  if (existing.cnt > 0) return;

  const now = new Date();
  const iso = (daysAgo: number) =>
    new Date(now.getTime() - daysAgo * 86400 * 1000).toISOString();
  const dateOnly = (daysAgo: number) =>
    new Date(now.getTime() - daysAgo * 86400 * 1000).toISOString().slice(0, 10);

  const demoPass = hashPassword("demo1234");

  // 1. Users: 1 Teacher + 6 Students
  const insertUser = db.prepare(
    "INSERT INTO users (id, email, name, role, password_hash, avatar_color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  );

  insertUser.run(
    "teacher-dat",
    "teacher@datenglish.vn",
    "Thầy Đạt",
    "teacher",
    demoPass,
    "#FF9F38",
    iso(30)
  );

  const students = [
    { id: "stu-linh", email: "linh@student.vn", name: "Nguyễn Thùy Linh", color: "#38C6BD" },
    { id: "stu-minh", email: "minh@student.vn", name: "Trần Quang Minh", color: "#FF8A5B" },
    { id: "stu-an", email: "an@student.vn", name: "Lê Hoàng An", color: "#4EA8DE" },
    { id: "stu-phuong", email: "phuong@student.vn", name: "Phạm Mai Phương", color: "#F59E0B" },
    { id: "stu-khoa", email: "khoa@student.vn", name: "Vũ Đăng Khoa", color: "#10B981" },
    { id: "stu-ngoc", email: "ngoc@student.vn", name: "Đỗ Bảo Ngọc", color: "#EC4899" },
  ];

  for (const s of students) {
    insertUser.run(s.id, s.email, s.name, "student", demoPass, s.color, iso(25));
  }

  // 2. Shared Demo Curriculum
  const currId = "curr-ielts-core-demo";
  db.prepare(
    `INSERT INTO curriculums (id, teacher_id, name, description, is_demo, source_type, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, 'demo', ?, ?)`
  ).run(
    currId,
    "teacher-dat",
    "IELTS Speaking & Writing Core 6.5–7.0 (Demo)",
    "Lộ trình 6 buổi trọng tâm Speaking Part 1–3 và Writing Task 1–2. Dùng chung cho nhiều lớp mà vẫn giữ tiến độ riêng.",
    iso(28),
    iso(28)
  );

  const lessons = [
    {
      id: "cl-tpl-1",
      order: 1,
      title: "Buổi 1: Speaking Part 1 — Mở rộng ý tự nhiên (ARE)",
      skill: "speaking",
      objectives: "Trả lời đủ 2–3 câu với Answer - Reason - Example, tránh trả lời cụt.",
      homework: "Thu âm 4 câu hỏi Part 1 chủ đề Hometown & Daily Routine.",
      materialsUrl: "https://docs.google.com/document/d/demo-speaking-part1",
      materialsLabel: "Handout Part 1 ARE Framework",
    },
    {
      id: "cl-tpl-2",
      order: 2,
      title: "Buổi 2: Writing Task 2 — Cấu trúc Body Paragraph & Chuỗi lập luận",
      skill: "writing",
      objectives: "Xây dựng đoạn thân bài mạch lạc: Topic sentence → Giải thích cơ chế → Ví dụ cụ thể.",
      homework: "Viết đầy đủ bài Writing Task 2 chủ đề Online Learning.",
      materialsUrl: "https://docs.google.com/document/d/demo-writing-task2-body",
      materialsLabel: "Slide Body Paragraph Logic Chain",
    },
    {
      id: "cl-tpl-3",
      order: 3,
      title: "Buổi 3: Speaking Part 2 — Miêu tả địa điểm & kể kỷ niệm",
      skill: "speaking",
      objectives: "Giữ nhịp nói 1.5–2 phút, nêu rõ lý do yêu thích và lồng ghép một kỷ niệm cụ thể.",
      homework: "Thu âm Speaking Part 2: Describe a place you love visiting.",
      materialsUrl: "https://docs.google.com/document/d/demo-speaking-part2-places",
      materialsLabel: "Cue Card & Storytelling Vocab",
    },
    {
      id: "cl-tpl-4",
      order: 4,
      title: "Buổi 4: Writing Task 1 — Dynamic Charts & Nhóm số liệu",
      skill: "writing",
      objectives: "Viết Overview nổi bật xu hướng chính và so sánh điểm giao/tốc độ tăng giảm.",
      homework: "Viết Overview + Body 1 cho biểu đồ đường Internet Usage.",
      materialsUrl: "https://docs.google.com/document/d/demo-writing-task1-charts",
      materialsLabel: "Sample Dynamic Charts Pack",
    },
    {
      id: "cl-tpl-5",
      order: 5,
      title: "Buổi 5: Speaking Part 3 — So sánh, giả định & lập luận hai chiều",
      skill: "speaking",
      objectives: "Phát triển câu trả lời trừu tượng theo khung quan điểm - giải thích - hệ quả.",
      homework: "Luyện 3 câu Part 3 chủ đề Education & Technology.",
      materialsUrl: "https://docs.google.com/document/d/demo-speaking-part3",
      materialsLabel: "Part 3 Discussion Prompts",
    },
    {
      id: "cl-tpl-6",
      order: 6,
      title: "Buổi 6: Writing Task 2 — Discussion & Opinion Balancing",
      skill: "writing",
      objectives: "Trình bày hai luồng quan điểm công bằng và chốt lập trường rõ ràng ở Conclusion.",
      homework: "Hoàn thiện bài Discuss Both Views về Remote Work.",
      materialsUrl: "https://docs.google.com/document/d/demo-writing-discussion",
      materialsLabel: "Band 7+ Discussion Model Essays",
    },
  ];

  const insertTplLesson = db.prepare(
    `INSERT INTO curriculum_lessons
     (id, curriculum_id, order_index, title, skill, objectives, homework_suggestion, materials_url, materials_label, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const l of lessons) {
    insertTplLesson.run(
      l.id,
      currId,
      l.order,
      l.title,
      l.skill,
      l.objectives,
      l.homework,
      l.materialsUrl,
      l.materialsLabel,
      iso(28),
      iso(28)
    );
  }

  // 3. Two Classes sharing the SAME curriculum
  const class1Id = "class-ielts-65";
  const class2Id = "class-ielts-70";

  db.prepare(
    `INSERT INTO classes (id, teacher_id, curriculum_id, name, target_band, schedule_label, invite_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    class1Id,
    "teacher-dat",
    currId,
    "IELTS 6.5 Intensive · T3/T5",
    "6.5",
    "Thứ 3 & Thứ 5 · 19:00–20:30",
    "DAT-65T35",
    iso(22)
  );

  db.prepare(
    `INSERT INTO classes (id, teacher_id, curriculum_id, name, target_band, schedule_label, invite_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    class2Id,
    "teacher-dat",
    currId,
    "IELTS 7.0 Evening · T2/T4",
    "7.0",
    "Thứ 2 & Thứ 4 · 20:00–21:30",
    "DAT-70T24",
    iso(18)
  );

  // Enrollments: 4 students in Class 1, 2 students in Class 2
  const insertEnroll = db.prepare(
    "INSERT INTO class_enrollments (id, class_id, student_id, target_band, joined_at) VALUES (?, ?, ?, ?, ?)"
  );
  insertEnroll.run("enr-1", class1Id, "stu-linh", "6.5", iso(21));
  insertEnroll.run("enr-2", class1Id, "stu-minh", "6.5", iso(21));
  insertEnroll.run("enr-3", class1Id, "stu-an", "6.0", iso(20));
  insertEnroll.run("enr-4", class1Id, "stu-phuong", "7.0", iso(20));
  insertEnroll.run("enr-5", class2Id, "stu-khoa", "7.0", iso(17));
  insertEnroll.run("enr-6", class2Id, "stu-ngoc", "7.5", iso(17));

  // Instantiate class_lessons for BOTH classes with DIFFERENT independent progress
  const insertClassLesson = db.prepare(
    `INSERT INTO class_lessons
     (id, class_id, curriculum_lesson_id, order_index, title, skill, objectives, homework_suggestion, materials_url, materials_label,
      status, taught_date, teacher_private_note, review_needed_note, review_target_lesson_id, review_needs_scheduling, history_locked, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // Class 1 progress: L1 taught, L2 taught, L3 partially_taught (with review note!), L4-L6 not_taught
  for (const l of lessons) {
    const id = `c1-l-${l.order}`;
    let status = "not_taught";
    let taughtDate: string | null = null;
    let privateNote = "";
    let reviewNote = "";
    let needsScheduling = 0;
    let locked = 0;

    if (l.order === 1) {
      status = "taught";
      taughtDate = dateOnly(10);
      privateNote = "Cả lớp nắm tốt khung ARE. An còn hơi ngập ngừng ở câu Follow-up.";
      locked = 1;
    } else if (l.order === 2) {
      status = "taught";
      taughtDate = dateOnly(6);
      privateNote = "Minh và Linh hay nhảy cóc bước giải thích nguyên nhân - kết quả trong Body 1.";
      locked = 1;
    } else if (l.order === 3) {
      status = "partially_taught";
      taughtDate = dateOnly(2);
      privateNote = "Mới kịp luyện phần mở bài và từ vựng miêu tả không gian, chưa đủ giờ luyện kể kỷ niệm.";
      reviewNote = "Ôn lại phần triển khai lý do yêu thích + lồng ghép 1 kỷ niệm cụ thể (30–45s) cho Speaking Part 2.";
      needsScheduling = 1;
      locked = 1;
    }

    insertClassLesson.run(
      id,
      class1Id,
      l.id,
      l.order,
      l.title,
      l.skill,
      l.objectives,
      l.homework,
      l.materialsUrl,
      l.materialsLabel,
      status,
      taughtDate,
      privateNote,
      reviewNote,
      null,
      needsScheduling,
      locked,
      iso(2)
    );
  }

  // Class 2 progress: L1 taught, L2-L6 not_taught (independent from Class 1)
  for (const l of lessons) {
    const id = `c2-l-${l.order}`;
    const isL1 = l.order === 1;
    insertClassLesson.run(
      id,
      class2Id,
      l.id,
      l.order,
      l.title,
      l.skill,
      l.objectives,
      l.homework,
      l.materialsUrl,
      l.materialsLabel,
      isL1 ? "taught" : "not_taught",
      isL1 ? dateOnly(3) : null,
      isL1 ? "Khoa và Ngọc phản xạ nhanh, có thể đẩy nhịp Part 3 sớm." : "",
      "",
      null,
      0,
      isL1 ? 1 : 0,
      iso(3)
    );
  }

  // 4. Assignments in Class 1: 1 Speaking Part 2 round + 1 Writing Task 2 round
  const asgSpeakId = "asg-c1-speaking-p2";
  const asgWriteId = "asg-c1-writing-t2";

  db.prepare(
    `INSERT INTO assignments (id, class_id, class_lesson_id, student_id, title, prompt, skill, part_or_task, due_date, created_by, created_at)
     VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    asgSpeakId,
    class1Id,
    "c1-l-3",
    "Đợt 1 · Speaking Part 2: Favorite Place",
    "Describe a place you love visiting in your free time.\nYou should say:\n• where it is\n• what you usually do there\n• who you go there with\n• and explain why you love this place so much.",
    "speaking",
    "Part 2",
    dateOnly(-3),
    "teacher-dat",
    iso(4)
  );

  db.prepare(
    `INSERT INTO assignments (id, class_id, class_lesson_id, student_id, title, prompt, skill, part_or_task, due_date, created_by, created_at)
     VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    asgWriteId,
    class1Id,
    "c1-l-2",
    "Đợt 1 · Writing Task 2: Online Learning",
    "Some people believe that online learning is more effective than traditional classroom study because it offers greater flexibility. To what extent do you agree or disagree? Write at least 250 words.",
    "writing",
    "Task 2",
    dateOnly(-2),
    "teacher-dat",
    iso(5)
  );

  // Also add 1 Speaking assignment in Class 2 so Class 2 has active work too
  const asgC2SpeakId = "asg-c2-speaking-p1";
  db.prepare(
    `INSERT INTO assignments (id, class_id, class_lesson_id, student_id, title, prompt, skill, part_or_task, due_date, created_by, created_at)
     VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    asgC2SpeakId,
    class2Id,
    "c2-l-1",
    "Đợt 1 · Speaking Part 1: Hometown & Routine",
    "Answer 4 Part 1 questions about your hometown and evening study routine using the ARE framework (20–30 seconds each).",
    "speaking",
    "Part 1",
    dateOnly(-4),
    "teacher-dat",
    iso(2)
  );

  // 5. Student Assignments
  const insertSA = db.prepare(
    "INSERT INTO student_assignments (id, assignment_id, student_id, class_id, status, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
  );

  // Class 1 - Speaking Part 2
  insertSA.run("sa-sp-linh", asgSpeakId, "stu-linh", class1Id, "revision_requested", iso(1));
  insertSA.run("sa-sp-minh", asgSpeakId, "stu-minh", class1Id, "pending_feedback", iso(1));
  insertSA.run("sa-sp-an", asgSpeakId, "stu-an", class1Id, "pending_feedback", iso(1));
  insertSA.run("sa-sp-phuong", asgSpeakId, "stu-phuong", class1Id, "completed", iso(2));

  // Class 1 - Writing Task 2
  insertSA.run("sa-wr-linh", asgWriteId, "stu-linh", class1Id, "pending_feedback", iso(1));
  insertSA.run("sa-wr-minh", asgWriteId, "stu-minh", class1Id, "pending_recheck", iso(0));
  insertSA.run("sa-wr-an", asgWriteId, "stu-an", class1Id, "not_submitted", iso(5));
  insertSA.run("sa-wr-phuong", asgWriteId, "stu-phuong", class1Id, "pending_feedback", iso(1));

  // Class 2 - Speaking Part 1
  insertSA.run("sa-c2-khoa", asgC2SpeakId, "stu-khoa", class2Id, "pending_feedback", iso(1));
  insertSA.run("sa-c2-ngoc", asgC2SpeakId, "stu-ngoc", class2Id, "not_submitted", iso(2));

  // 6. Generate real private WAV audio files for Speaking submissions
  const storageDir = getPrivateStorageDir();
  const audioSpecs = [
    {
      fileId: "file-audio-linh-v1",
      owner: "stu-linh",
      classId: class1Id,
      saId: "sa-sp-linh",
      name: "linh-speaking-part2-place.wav",
      key: "demo-linh-sp2-v1.wav",
      freq: 280,
    },
    {
      fileId: "file-audio-minh-v1",
      owner: "stu-minh",
      classId: class1Id,
      saId: "sa-sp-minh",
      name: "minh-speaking-part2-place.wav",
      key: "demo-minh-sp2-v1.wav",
      freq: 220,
    },
    {
      fileId: "file-audio-an-v1",
      owner: "stu-an",
      classId: class1Id,
      saId: "sa-sp-an",
      name: "an-speaking-part2-place.wav",
      key: "demo-an-sp2-v1.wav",
      freq: 245,
    },
    {
      fileId: "file-audio-phuong-v1",
      owner: "stu-phuong",
      classId: class1Id,
      saId: "sa-sp-phuong",
      name: "phuong-speaking-part2-place.wav",
      key: "demo-phuong-sp2-v1.wav",
      freq: 310,
    },
    {
      fileId: "file-audio-khoa-v1",
      owner: "stu-khoa",
      classId: class2Id,
      saId: "sa-c2-khoa",
      name: "khoa-speaking-part1.wav",
      key: "demo-khoa-sp1-v1.wav",
      freq: 235,
    },
  ];

  const insertFile = db.prepare(
    `INSERT INTO private_files (id, owner_student_id, class_id, student_assignment_id, original_name, mime_type, size_bytes, storage_key, created_at)
     VALUES (?, ?, ?, ?, ?, 'audio/wav', ?, ?, ?)`
  );

  for (const a of audioSpecs) {
    const dest = path.join(storageDir, a.key);
    const bytes = generateDemoWavFile(dest, 52, a.freq);
    insertFile.run(a.fileId, a.owner, a.classId, a.saId, a.name, bytes, a.key, iso(2));
  }

  // 7. Submission Versions
  const insertSub = db.prepare(
    `INSERT INTO submission_versions (id, student_assignment_id, version_number, content_text, external_url, audio_file_id, submitted_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // Speaking Part 2 submissions
  insertSub.run(
    "sub-sp-linh-v1",
    "sa-sp-linh",
    1,
    "Ghi chú của em: Em nói về quán cà phê sách ở gần Hồ Tây. Đoạn đầu giới thiệu vị trí và không gian, khoảng 0:42 em nói rất thích nơi này nhưng hơi bí ý nên kết hơi nhanh.",
    "",
    "file-audio-linh-v1",
    iso(2),
    "stu-linh"
  );

  insertSub.run(
    "sub-sp-minh-v1",
    "sa-sp-minh",
    1,
    "Em nói về công viên Thống Nhất nơi em chạy bộ cuối tuần cùng nhóm bạn.",
    "",
    "file-audio-minh-v1",
    iso(2),
    "stu-minh"
  );

  insertSub.run(
    "sub-sp-an-v1",
    "sa-sp-an",
    1,
    "Em thu âm nói về thư viện trường đại học, khoảng 1 phút 45 giây.",
    "",
    "file-audio-an-v1",
    iso(1),
    "stu-an"
  );

  insertSub.run(
    "sub-sp-phuong-v1",
    "sa-sp-phuong",
    1,
    "Em nói về bãi biển Đà Nẵng với kỷ niệm đi cùng gia đình mùa hè năm ngoái.",
    "",
    "file-audio-phuong-v1",
    iso(3),
    "stu-phuong"
  );

  insertSub.run(
    "sub-c2-khoa-v1",
    "sa-c2-khoa",
    1,
    "Bài ghi âm Part 1 của Khoa (4 câu hỏi Hometown & Daily Routine).",
    "",
    "file-audio-khoa-v1",
    iso(1),
    "stu-khoa"
  );

  // Writing Task 2 submissions — including Minh's exact prompt example (V1 + V2 revision!)
  insertSub.run(
    "sub-wr-minh-v1",
    "sa-wr-minh",
    1,
    `In recent years, online learning has become increasingly popular around the world. While traditional classrooms still have clear benefits, I largely agree that studying online can be more effective for many learners.

First of all, online learning is very flexible compared to attending physical classes. Because students can study online flexibly, they learn much more effectively and achieve higher scores in their exams. For instance, many university students choose digital courses instead of commuting to campus every morning.

On the other hand, traditional classrooms provide immediate face-to-face interaction with teachers, which can keep younger learners focused. However, with modern interactive tools, online platforms are gradually closing this gap.

In conclusion, although physical classrooms remain useful, the flexibility of online education makes it a more effective option for self-motivated learners.`,
    "https://docs.google.com/document/d/demo-minh-writing-v1",
    null,
    iso(3),
    "stu-minh"
  );

  insertSub.run(
    "sub-wr-minh-v2",
    "sa-wr-minh",
    2,
    `In recent years, online learning has become increasingly popular around the world. While traditional classrooms still have clear benefits, I largely agree that studying online can be more effective for many learners.

First of all, online learning is far more flexible than attending physical classes. Because learners can choose when to watch lectures and review difficult recordings, they can schedule study sessions during their peak concentration hours rather than feeling exhausted after a long commute. As a result, they are able to maintain a consistent daily study routine, which directly leads to deeper retention and better academic performance. For instance, working adults who study IELTS online for 45 minutes every morning often progress more steadily than those who miss fixed evening classes due to overtime.

On the other hand, traditional classrooms provide immediate face-to-face interaction with teachers, which can keep younger learners focused. However, with modern interactive tools, online platforms are gradually closing this gap.

In conclusion, although physical classrooms remain useful, the flexibility of online education makes it a more effective option for self-motivated learners.`,
    "https://docs.google.com/document/d/demo-minh-writing-v2",
    null,
    iso(0),
    "stu-minh"
  );

  insertSub.run(
    "sub-wr-linh-v1",
    "sa-wr-linh",
    1,
    `Online education has transformed the way people acquire knowledge today. In my opinion, although digital courses offer convenience, traditional classrooms are still equally effective for building deep understanding.

To begin with, online courses allow students to access high-quality lectures from anywhere in the world. They can replay complex explanations and learn at their own pace, which reduces anxiety for shy students who hesitate to ask questions in public.

Nevertheless, studying in a physical classroom encourages real-time discussion and peer accountability. When students sit together with a teacher, they receive instant feedback on mistakes and stay motivated throughout the course.

Overall, I believe online learning is highly effective for independent learners, but combining it with classroom interaction brings the best results.`,
    "",
    null,
    iso(1),
    "stu-linh"
  );

  insertSub.run(
    "sub-wr-phuong-v1",
    "sa-wr-phuong",
    1,
    `Digital platforms have reshaped modern education, prompting debate over whether online study outperforms traditional classrooms. I partly agree with this view because effectiveness depends heavily on a learner's discipline and study goals.

On the one hand, online learning eliminates travel time and lets students allocate energy to targeted practice. Recorded lessons and digital quizzes allow learners to revisit weak areas repeatedly until they master them.

On the other hand, without physical supervision, many students struggle with distractions at home. In contrast, a structured classroom environment fosters immediate collaboration and spoken communication skills that screens cannot fully replicate.`,
    "https://docs.google.com/document/d/demo-phuong-writing-v1",
    null,
    iso(1),
    "stu-phuong"
  );

  // 8. Feedbacks — including BOTH prompt demo examples + 1 draft + 1 completed!
  const insertFb = db.prepare(
    `INSERT INTO feedbacks
     (id, student_assignment_id, submission_version_id, teacher_id, status, strengths, areas_to_improve, next_action_goal, anchors_json, criteria_scores_json, require_revision, recheck_outcome, teacher_private_note, sent_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // Demo Example 1: Speaking Part 2 for Linh (Sent, requires revision)
  insertFb.run(
    "fb-sp-linh-v1",
    "sa-sp-linh",
    "sub-sp-linh-v1",
    "teacher-dat",
    "sent",
    "Phát âm rõ ràng, ngữ điệu tự nhiên khi giới thiệu vị trí quán cà phê sách và không gian yên tĩnh gần Hồ Tây.",
    "Ở 0:42, em nói rất thích địa điểm này nhưng chưa giải thích vì sao và chuyển sang kết bài hơi vội.",
    "Thu lại đoạn 30–45 giây, thêm một lý do cụ thể vì sao em thích quán đó và lồng ghép một kỷ niệm đáng nhớ tại đây.",
    JSON.stringify([
      {
        type: "timestamp",
        ref: "0:42",
        note: "Nói rất thích địa điểm nhưng chưa giải thích vì sao",
      },
    ]),
    JSON.stringify({ FC: 6.0, LR: 6.5, GRA: 6.0, P: 6.5 }),
    1,
    null,
    "Ghi chú riêng GV: Linh phát âm tốt, chỉ cần quen thói quen dừng lại kể 1 mini-story ở nửa sau Part 2.",
    iso(1),
    iso(1),
    iso(1)
  );

  // Demo Example 2: Writing Task 2 for Minh (Sent, required revision -> Minh already submitted V2!)
  insertFb.run(
    "fb-wr-minh-v1",
    "sa-wr-minh",
    "sub-wr-minh-v1",
    "teacher-dat",
    "sent",
    "Bố cục 4 đoạn rõ ràng, nêu quan điểm ngay từ mở bài và có đối chiếu với lớp học truyền thống ở Body 2.",
    "Body 1 chuyển thẳng từ “học online linh hoạt” sang “học hiệu quả hơn” mà thiếu bước giải thích cơ chế ở giữa.",
    "Viết lại 2–3 câu trong Body 1 để chỉ ra tính linh hoạt giúp người học sắp xếp thời gian và duy trì việc học đều đặn như thế nào.",
    JSON.stringify([
      {
        type: "quote",
        ref: "Because students can study online flexibly, they learn much more effectively and achieve higher scores in their exams.",
        note: "Thiếu bước giải thích trung gian giữa linh hoạt và hiệu quả",
      },
    ]),
    JSON.stringify({ TR: 6.0, CC: 6.0, LR: 6.5, GRA: 6.5 }),
    1,
    null,
    "Ghi chú riêng GV: Minh hay viết tắt logic ở Body 1, cần kiểm tra kỹ bản sửa V2 xem đã có chuỗi nguyên nhân - kết quả chưa.",
    iso(2),
    iso(2),
    iso(2)
  );

  // Draft feedback on Minh's Speaking Part 2 (MUST NOT be visible to Minh!)
  insertFb.run(
    "fb-sp-minh-draft",
    "sa-sp-minh",
    "sub-sp-minh-v1",
    "teacher-dat",
    "draft",
    "Tốc độ nói đều, vốn từ chủ đề thể thao khá tự nhiên.",
    "Nháp nội bộ: Cần nghe lại đoạn cuối xem Minh có lặp từ 'relaxing' quá nhiều không.",
    "Thay thế từ 'relaxing' bằng 2 cụm miêu tả cảm giác cụ thể hơn.",
    JSON.stringify([{ type: "timestamp", ref: "0:35", note: "Lặp từ relaxing" }]),
    null,
    1,
    null,
    "Ghi chú riêng GV: Chưa gửi cho Minh, đang chấm dở.",
    null,
    iso(1),
    iso(1)
  );

  // Completed feedback without requiring revision (Phương - Speaking Part 2)
  insertFb.run(
    "fb-sp-phuong-v1",
    "sa-sp-phuong",
    "sub-sp-phuong-v1",
    "teacher-dat",
    "sent",
    "Kể chuyện mạch lạc đủ 2 phút, kỷ niệm đi Đà Nẵng cùng gia đình rất tự nhiên và giàu chi tiết.",
    "Một vài chỗ chia thì quá khứ đơn bị quên đuôi -ed khi kể nhanh.",
    "Ở lần nói tới, giữ nhịp chậm lại 10% khi kể sự kiện quá khứ để kiểm soát đuôi -ed.",
    JSON.stringify([{ type: "timestamp", ref: "0:28", note: "Chú ý thì quá khứ đơn" }]),
    JSON.stringify({ FC: 7.0, LR: 7.0, GRA: 6.5, P: 7.0 }),
    0,
    null,
    "Phương làm rất tốt, không cần nộp lại bản sửa.",
    iso(2),
    iso(2),
    iso(2)
  );
}
