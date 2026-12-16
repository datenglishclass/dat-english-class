-- DAT's English Class — PostgreSQL Schema for Supabase
-- Note: The app auto-creates these tables on first boot when DATABASE_URL is configured.
-- You can also paste this file into Supabase SQL Editor if you prefer creating them upfront.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('teacher', 'student')),
  password_hash TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#38C6BD',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS curriculums (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0,
  source_type TEXT NOT NULL DEFAULT 'blank',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  track TEXT NOT NULL DEFAULT 'ws',              -- 'ws' Writing/Speaking, 'rl' Reading/Listening
  lessons_per_week INTEGER NOT NULL DEFAULT 2
);

CREATE TABLE IF NOT EXISTS curriculum_lessons (
  id TEXT PRIMARY KEY,
  curriculum_id TEXT NOT NULL REFERENCES curriculums(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL,
  title TEXT NOT NULL,
  skill TEXT NOT NULL CHECK(skill IN ('speaking', 'writing', 'mixed', 'reading', 'listening')),
  objectives TEXT NOT NULL DEFAULT '',
  homework_suggestion TEXT NOT NULL DEFAULT '',
  materials_url TEXT NOT NULL DEFAULT '',
  materials_label TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  curriculum_id TEXT NOT NULL REFERENCES curriculums(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  target_band TEXT NOT NULL DEFAULT '6.5',
  schedule_label TEXT NOT NULL DEFAULT '',
  invite_code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  rl_curriculum_id TEXT,                         -- Reading/Listening curriculum running alongside
  ielts_class_code TEXT NOT NULL DEFAULT '',     -- linked class on IELTS DAT English
  ielts_class_name TEXT NOT NULL DEFAULT '',
  ielts_synced_at TEXT
);

CREATE TABLE IF NOT EXISTS class_enrollments (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_band TEXT,
  joined_at TEXT NOT NULL,
  UNIQUE(class_id, student_id)
);

CREATE TABLE IF NOT EXISTS class_lessons (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  curriculum_lesson_id TEXT REFERENCES curriculum_lessons(id) ON DELETE SET NULL,
  order_index INTEGER NOT NULL,
  title TEXT NOT NULL,
  skill TEXT NOT NULL CHECK(skill IN ('speaking', 'writing', 'mixed', 'reading', 'listening')),
  objectives TEXT NOT NULL DEFAULT '',
  homework_suggestion TEXT NOT NULL DEFAULT '',
  materials_url TEXT NOT NULL DEFAULT '',
  materials_label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'not_taught' CHECK(status IN ('not_taught', 'partially_taught', 'taught')),
  taught_date TEXT,
  teacher_private_note TEXT NOT NULL DEFAULT '',
  review_needed_note TEXT NOT NULL DEFAULT '',
  review_target_lesson_id TEXT,
  review_needs_scheduling INTEGER NOT NULL DEFAULT 0,
  history_locked INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  track TEXT NOT NULL DEFAULT 'ws'
);

CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  class_lesson_id TEXT REFERENCES class_lessons(id) ON DELETE SET NULL,
  student_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  skill TEXT NOT NULL CHECK(skill IN ('speaking', 'writing', 'reading', 'listening')),
  part_or_task TEXT NOT NULL DEFAULT '',
  due_date TEXT,
  template_doc_url TEXT NOT NULL DEFAULT '',
  template_doc_title TEXT NOT NULL DEFAULT '',
  make_copy_per_student INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  ielts_test_id TEXT NOT NULL DEFAULT '',        -- Reading/Listening: test on IELTS DAT English
  ielts_mode TEXT NOT NULL DEFAULT '',           -- full | p1..p4
  ielts_test_title TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS student_assignments (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'not_submitted' CHECK(status IN (
    'not_submitted',
    'pending_feedback',
    'revision_requested',
    'pending_recheck',
    'completed'
  )),
  student_doc_url TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  score INTEGER,                                 -- Reading/Listening result pulled from IELTS DAT English
  score_total INTEGER,
  score_band TEXT,
  scored_at TEXT,
  UNIQUE(assignment_id, student_id)
);

CREATE TABLE IF NOT EXISTS private_files (
  id TEXT PRIMARY KEY,
  owner_student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_assignment_id TEXT NOT NULL REFERENCES student_assignments(id) ON DELETE CASCADE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS submission_versions (
  id TEXT PRIMARY KEY,
  student_assignment_id TEXT NOT NULL REFERENCES student_assignments(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  content_text TEXT NOT NULL DEFAULT '',
  external_url TEXT NOT NULL DEFAULT '',
  audio_file_id TEXT REFERENCES private_files(id) ON DELETE SET NULL,
  submitted_at TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS feedbacks (
  id TEXT PRIMARY KEY,
  student_assignment_id TEXT NOT NULL REFERENCES student_assignments(id) ON DELETE CASCADE,
  submission_version_id TEXT REFERENCES submission_versions(id) ON DELETE SET NULL,
  teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'sent')),
  strengths TEXT NOT NULL DEFAULT '',
  areas_to_improve TEXT NOT NULL DEFAULT '',
  next_action_goal TEXT NOT NULL DEFAULT '',
  anchors_json TEXT NOT NULL DEFAULT '[]',
  criteria_scores_json TEXT,
  require_revision INTEGER NOT NULL DEFAULT 0,
  recheck_outcome TEXT CHECK(recheck_outcome IN ('improved', 'needs_more_practice') OR recheck_outcome IS NULL),
  teacher_private_note TEXT NOT NULL DEFAULT '',
  feedback_file_id TEXT REFERENCES private_files(id) ON DELETE SET NULL,
  sent_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS student_streaks (
  student_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  last_active_date TEXT,
  total_active_days INTEGER NOT NULL DEFAULT 0,
  active_dates_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_classes_teacher ON classes(teacher_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON class_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_class_lessons_class ON class_lessons(class_id, order_index);
CREATE INDEX IF NOT EXISTS idx_student_assignments_class ON student_assignments(class_id, status);
CREATE INDEX IF NOT EXISTS idx_student_assignments_student ON student_assignments(student_id, status);
CREATE INDEX IF NOT EXISTS idx_feedbacks_sa ON feedbacks(student_assignment_id, status);
CREATE INDEX IF NOT EXISTS idx_streaks_current ON student_streaks(current_streak DESC, longest_streak DESC);

-- Khóa Data API của Supabase: bật RLS, không tạo policy nào -> khóa anon/authenticated
-- không đọc/ghi được gì. App kết nối bằng chủ bảng (postgres) nên vẫn chạy bình thường.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE curriculums ENABLE ROW LEVEL SECURITY;
ALTER TABLE curriculum_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE private_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE submission_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_streaks ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS login_attempts (
  key TEXT PRIMARY KEY,
  fails INTEGER NOT NULL DEFAULT 0,
  first_at TEXT NOT NULL,
  locked_until TEXT
);
ALTER TABLE login_attempts ENABLE ROW LEVEL SECURITY;

-- Teacher accounts can be locked (co-teachers who leave keep their history).
ALTER TABLE users ADD COLUMN IF NOT EXISTS disabled INTEGER NOT NULL DEFAULT 0;
