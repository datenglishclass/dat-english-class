import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

let dbInstance: DatabaseSync | null = null;

export function getDatabasePath(): string {
  const configured = process.env.DATABASE_PATH || "./data/dat-english-class.db";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
}

export function getPrivateStorageDir(): string {
  const configured = process.env.PRIVATE_STORAGE_DIR || "./storage/private";
  const resolved = path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
  if (!fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }
  return resolved;
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath = getDatabasePath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  initializeSchema(db);
  dbInstance = db;
  return db;
}

export function initializeSchema(db: DatabaseSync): void {
  db.exec(`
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
      source_type TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS curriculum_lessons (
      id TEXT PRIMARY KEY,
      curriculum_id TEXT NOT NULL REFERENCES curriculums(id) ON DELETE CASCADE,
      order_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      skill TEXT NOT NULL DEFAULT 'mixed' CHECK(skill IN ('speaking', 'writing', 'mixed')),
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
      curriculum_id TEXT REFERENCES curriculums(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      target_band TEXT,
      schedule_label TEXT NOT NULL DEFAULT '',
      invite_code TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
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
      skill TEXT NOT NULL DEFAULT 'mixed' CHECK(skill IN ('speaking', 'writing', 'mixed')),
      objectives TEXT NOT NULL DEFAULT '',
      homework_suggestion TEXT NOT NULL DEFAULT '',
      materials_url TEXT NOT NULL DEFAULT '',
      materials_label TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'not_taught' CHECK(status IN ('not_taught', 'partially_taught', 'taught')),
      taught_date TEXT,
      teacher_private_note TEXT NOT NULL DEFAULT '',
      review_needed_note TEXT NOT NULL DEFAULT '',
      review_target_lesson_id TEXT REFERENCES class_lessons(id) ON DELETE SET NULL,
      review_needs_scheduling INTEGER NOT NULL DEFAULT 0,
      history_locked INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      class_lesson_id TEXT REFERENCES class_lessons(id) ON DELETE SET NULL,
      student_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      prompt TEXT NOT NULL,
      skill TEXT NOT NULL CHECK(skill IN ('speaking', 'writing')),
      part_or_task TEXT NOT NULL,
      due_date TEXT,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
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
      updated_at TEXT NOT NULL,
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
  `);

  // Safe migrations for existing databases
  ensureColumn(db, "assignments", "template_doc_url", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "assignments", "template_doc_title", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "assignments", "make_copy_per_student", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "student_assignments", "student_doc_url", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(
    db,
    "feedbacks",
    "feedback_file_id",
    "TEXT REFERENCES private_files(id) ON DELETE SET NULL"
  );
}

function ensureColumn(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string
): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{
    name: string;
  }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}
