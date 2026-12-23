import fs from "node:fs";
import path from "node:path";
import pg from "pg";

// Parse PostgreSQL int8 (BIGINT, e.g. COUNT(*)/SUM) as JS numbers for parity with SQLite
pg.types.setTypeParser(20, (val: string) => parseInt(val, 10));

type SqliteDb = {
  exec: (sql: string) => void;
  prepare: (sql: string) => {
    all: (...params: unknown[]) => unknown[];
    get: (...params: unknown[]) => unknown;
    run: (...params: unknown[]) => { changes?: number | bigint };
  };
};

let pgPool: pg.Pool | null = null;
let sqliteInstance: SqliteDb | null = null;
let initPromise: Promise<void> | null = null;

export function isPostgresMode(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

export function getDatabasePath(): string {
  const configured = process.env.DATABASE_PATH || "./data/dat-english-class.db";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
}

/**
 * Converts SQLite-style `?` placeholders into PostgreSQL `$1, $2, ...`
 * while safely ignoring `?` inside single-quoted SQL string literals.
 */
function toPostgresParams(sql: string): string {
  let out = "";
  let idx = 0;
  let inSingle = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingle && sql[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        inSingle = !inSingle;
      }
      continue;
    }
    if (!inSingle && ch === "?") {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function getPgPool(): pg.Pool {
  if (pgPool) return pgPool;
  const url = process.env.DATABASE_URL!.trim();
  const isLocalPg =
    url.includes("localhost") || url.includes("127.0.0.1");
  pgPool = new pg.Pool({
    connectionString: url,
    max: 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
    ssl: isLocalPg ? undefined : { rejectUnauthorized: false },
  });
  return pgPool;
}

async function getSqliteDb(): Promise<SqliteDb> {
  if (sqliteInstance) return sqliteInstance;
  const dbPath = getDatabasePath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const sqliteMod = await import("node:sqlite");
  const db = new sqliteMod.DatabaseSync(dbPath) as unknown as SqliteDb;
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  sqliteInstance = db;
  return db;
}

export const APP_TABLES = [
  "users",
  "sessions",
  "curriculums",
  "curriculum_lessons",
  "classes",
  "class_enrollments",
  "class_lessons",
  "assignments",
  "student_assignments",
  "private_files",
  "submission_versions",
  "feedbacks",
  "student_streaks",
  "login_attempts",
  "messages",
  "message_files",
  "message_reads",
  "push_subscriptions",
  "notify_log",
  "oauth_codes",
  "mcp_grants",
  "vocab_sets",
  "vocab_items",
  "vocab_progress",
  "vocab_plays",
  "vocab_badges",
  "vocab_week_awards",
  "vocab_hidden",
  "ai_speaking_drafts",
];

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('teacher', 'student')),
    password_hash TEXT NOT NULL,
    avatar_color TEXT NOT NULL DEFAULT '#38C6BD',
    disabled INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS curriculums (
    id TEXT PRIMARY KEY,
    teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    is_demo INTEGER NOT NULL DEFAULT 0,
    source_type TEXT NOT NULL DEFAULT 'blank',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS curriculum_lessons (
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
  )`,
  `CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY,
    teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    curriculum_id TEXT NOT NULL REFERENCES curriculums(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    target_band TEXT NOT NULL DEFAULT '6.5',
    schedule_label TEXT NOT NULL DEFAULT '',
    invite_code TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS class_enrollments (
    id TEXT PRIMARY KEY,
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_band TEXT,
    joined_at TEXT NOT NULL,
    UNIQUE(class_id, student_id)
  )`,
  `CREATE TABLE IF NOT EXISTS class_lessons (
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
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS assignments (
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
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS student_assignments (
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
    UNIQUE(assignment_id, student_id)
  )`,
  `CREATE TABLE IF NOT EXISTS private_files (
    id TEXT PRIMARY KEY,
    owner_student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    student_assignment_id TEXT NOT NULL REFERENCES student_assignments(id) ON DELETE CASCADE,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    storage_key TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS submission_versions (
    id TEXT PRIMARY KEY,
    student_assignment_id TEXT NOT NULL REFERENCES student_assignments(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    content_text TEXT NOT NULL DEFAULT '',
    external_url TEXT NOT NULL DEFAULT '',
    audio_file_id TEXT REFERENCES private_files(id) ON DELETE SET NULL,
    submitted_at TEXT NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS feedbacks (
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
  )`,
  `CREATE TABLE IF NOT EXISTS student_streaks (
    student_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    current_streak INTEGER NOT NULL DEFAULT 0,
    longest_streak INTEGER NOT NULL DEFAULT 0,
    last_active_date TEXT,
    total_active_days INTEGER NOT NULL DEFAULT 0,
    active_dates_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
    key TEXT PRIMARY KEY,
    fails INTEGER NOT NULL DEFAULT 0,
    first_at TEXT NOT NULL,
    locked_until TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    student_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS message_files (
    message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    storage_key TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS message_reads (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    thread_id TEXT NOT NULL,
    last_read_at TEXT NOT NULL,
    PRIMARY KEY (user_id, class_id, thread_id)
  )`,
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notify_log (
    key TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
  )`,
  // Claude connector (lib/mcp/oauth.ts): login codes and connections, hashes only
  `CREATE TABLE IF NOT EXISTS oauth_codes (
    code_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL,
    redirect_uri TEXT NOT NULL,
    code_challenge TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS mcp_grants (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL,
    refresh_hash TEXT NOT NULL UNIQUE,
    prev_refresh_hash TEXT NOT NULL DEFAULT '',
    refreshed_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_used_at TEXT NOT NULL
  )`,
  // Đua từ vựng: class word sets (teacher) and personal sets (student, may be shared to a class)
  `CREATE TABLE IF NOT EXISTS vocab_sets (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    class_id TEXT REFERENCES classes(id) ON DELETE SET NULL,
    kind TEXT NOT NULL CHECK(kind IN ('class', 'personal')),
    title TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    shared INTEGER NOT NULL DEFAULT 0,
    item_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS vocab_items (
    id TEXT PRIMARY KEY,
    set_id TEXT NOT NULL REFERENCES vocab_sets(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL,
    term TEXT NOT NULL,
    meaning TEXT NOT NULL,
    ipa TEXT NOT NULL DEFAULT '',
    pos TEXT NOT NULL DEFAULT '',
    example TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS vocab_progress (
    student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL REFERENCES vocab_items(id) ON DELETE CASCADE,
    box INTEGER NOT NULL DEFAULT 0,
    right_count INTEGER NOT NULL DEFAULT 0,
    wrong_count INTEGER NOT NULL DEFAULT 0,
    last_seen_at TEXT NOT NULL,
    due_at TEXT NOT NULL,
    PRIMARY KEY (student_id, item_id)
  )`,
  `CREATE TABLE IF NOT EXISTS vocab_plays (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    class_id TEXT REFERENCES classes(id) ON DELETE SET NULL,
    set_id TEXT,
    game TEXT NOT NULL,
    correct INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0,
    max_combo INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    xp INTEGER NOT NULL DEFAULT 0,
    day TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS vocab_badges (
    student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    badge_id TEXT NOT NULL,
    earned_at TEXT NOT NULL,
    PRIMARY KEY (student_id, badge_id)
  )`,
  `CREATE TABLE IF NOT EXISTS vocab_week_awards (
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    week_start TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (class_id, week_start)
  )`,
  `CREATE TABLE IF NOT EXISTS vocab_hidden (
    student_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL
  )`,
  // What Gemini heard in one recording (lib/speaking-ai.ts). Teachers only, never sent to students.
  `CREATE TABLE IF NOT EXISTS ai_speaking_drafts (
    submission_version_id TEXT PRIMARY KEY REFERENCES submission_versions(id) ON DELETE CASCADE,
    student_assignment_id TEXT NOT NULL REFERENCES student_assignments(id) ON DELETE CASCADE,
    run_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('running', 'done', 'failed')),
    mode TEXT NOT NULL CHECK(mode IN ('drill', 'answer')),
    reference TEXT NOT NULL DEFAULT '',
    result_json TEXT,
    error TEXT NOT NULL DEFAULT '',
    started_at TEXT NOT NULL,
    finished_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ai_speaking_sa ON ai_speaking_drafts(student_assignment_id)`,
  `CREATE INDEX IF NOT EXISTS idx_vocab_sets_class ON vocab_sets(class_id, kind)`,
  `CREATE INDEX IF NOT EXISTS idx_vocab_sets_owner ON vocab_sets(owner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_vocab_items_set ON vocab_items(set_id, order_index)`,
  `CREATE INDEX IF NOT EXISTS idx_vocab_plays_class ON vocab_plays(class_id, day)`,
  `CREATE INDEX IF NOT EXISTS idx_vocab_plays_student ON vocab_plays(student_id, day)`,
  `CREATE INDEX IF NOT EXISTS idx_vocab_plays_set ON vocab_plays(set_id, game)`,
  `CREATE INDEX IF NOT EXISTS idx_vocab_progress_due ON vocab_progress(student_id, due_at)`,
  `CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(class_id, student_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_message_files_class ON message_files(class_id)`,
  `CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_classes_teacher ON classes(teacher_id)`,
  `CREATE INDEX IF NOT EXISTS idx_enrollments_student ON class_enrollments(student_id)`,
  `CREATE INDEX IF NOT EXISTS idx_class_lessons_class ON class_lessons(class_id, order_index)`,
  `CREATE INDEX IF NOT EXISTS idx_student_assignments_class ON student_assignments(class_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_student_assignments_student ON student_assignments(student_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_feedbacks_sa ON feedbacks(student_assignment_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_streaks_current ON student_streaks(current_streak DESC, longest_streak DESC)`,
];

// Columns added for Reading/Listening (both engines). class_lessons.track: 'ws' = the
// Writing/Speaking curriculum, 'rl' = the Reading/Listening curriculum running alongside it.
const RL_COLUMNS: Array<[string, string, string]> = [
  ["curriculums", "track", "TEXT NOT NULL DEFAULT 'ws'"],
  ["curriculums", "lessons_per_week", "INTEGER NOT NULL DEFAULT 2"],
  ["classes", "rl_curriculum_id", "TEXT"],
  ["classes", "ielts_class_code", "TEXT NOT NULL DEFAULT ''"],
  ["classes", "ielts_class_name", "TEXT NOT NULL DEFAULT ''"],
  ["classes", "ielts_synced_at", "TEXT"],
  ["class_lessons", "track", "TEXT NOT NULL DEFAULT 'ws'"],
  ["assignments", "ielts_test_id", "TEXT NOT NULL DEFAULT ''"],
  ["assignments", "ielts_mode", "TEXT NOT NULL DEFAULT ''"],
  ["assignments", "ielts_test_title", "TEXT NOT NULL DEFAULT ''"],
  ["student_assignments", "score", "INTEGER"],
  ["student_assignments", "score_total", "INTEGER"],
  ["student_assignments", "score_band", "TEXT"],
  ["student_assignments", "scored_at", "TEXT"],
];

// Existing Postgres tables were created with the old skill lists; widen them once.
// (SQLite cannot alter a CHECK: only new local databases get the wider lists.)
const SKILL_CHECKS: Array<[string, string[]]> = [
  ["curriculum_lessons", ["speaking", "writing", "mixed", "reading", "listening"]],
  ["class_lessons", ["speaking", "writing", "mixed", "reading", "listening"]],
  ["assignments", ["speaking", "writing", "reading", "listening"]],
];

function ensureSqliteColumn(
  db: SqliteDb,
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

export async function ensureDbReady(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (isPostgresMode()) {
      const pool = getPgPool();
      for (const stmt of SCHEMA_STATEMENTS) {
        await pool.query(stmt);
      }
      // Safe column migrations for existing Postgres schemas
      await pool.query(
        `ALTER TABLE assignments ADD COLUMN IF NOT EXISTS template_doc_url TEXT NOT NULL DEFAULT ''`
      );
      await pool.query(
        `ALTER TABLE assignments ADD COLUMN IF NOT EXISTS template_doc_title TEXT NOT NULL DEFAULT ''`
      );
      await pool.query(
        `ALTER TABLE assignments ADD COLUMN IF NOT EXISTS make_copy_per_student INTEGER NOT NULL DEFAULT 0`
      );
      await pool.query(
        `ALTER TABLE student_assignments ADD COLUMN IF NOT EXISTS student_doc_url TEXT NOT NULL DEFAULT ''`
      );
      await pool.query(
        `ALTER TABLE feedbacks ADD COLUMN IF NOT EXISTS feedback_file_id TEXT REFERENCES private_files(id) ON DELETE SET NULL`
      );
      await pool.query(
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS disabled INTEGER NOT NULL DEFAULT 0`
      );
      // Reading/Listening: second curriculum track per class + homework done on IELTS DAT English
      const present = await pool.query<{ table_name: string; column_name: string }>(
        `SELECT table_name, column_name FROM information_schema.columns
         WHERE table_schema = current_schema() AND table_name = ANY($1)`,
        [[...new Set(RL_COLUMNS.map(([t]) => t))]]
      );
      const have = new Set(present.rows.map((r) => `${r.table_name}.${r.column_name}`));
      for (const [table, column, definition] of RL_COLUMNS) {
        if (have.has(`${table}.${column}`)) continue;
        await pool.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${definition}`);
      }
      for (const [table, allowed] of SKILL_CHECKS) {
        const list = allowed.map((s) => `'${s}'`).join(", ");
        // Find the old CHECK by what it says, not by its name; tolerate a second
        // server instance doing the same thing at the same moment.
        await pool.query(
          `DO $do$ DECLARE c record; BEGIN
             FOR c IN SELECT conname FROM pg_constraint
                       WHERE conrelid = '${table}'::regclass AND contype = 'c'
                         AND pg_get_constraintdef(oid) LIKE '%skill%'
                         AND pg_get_constraintdef(oid) NOT LIKE '%listening%'
             LOOP
               EXECUTE format('ALTER TABLE ${table} DROP CONSTRAINT IF EXISTS %I', c.conname);
             END LOOP;
             IF NOT EXISTS (SELECT 1 FROM pg_constraint
                             WHERE conrelid = '${table}'::regclass AND contype = 'c'
                               AND pg_get_constraintdef(oid) LIKE '%listening%') THEN
               BEGIN
                 ALTER TABLE ${table} ADD CONSTRAINT ${table}_skill_check CHECK (skill IN (${list}));
               EXCEPTION WHEN duplicate_object THEN NULL;
               END;
             END IF;
           END $do$`
        );
      }
      // Supabase exposes the public schema through its REST Data API. Turn on
      // RLS with no policies so anon/authenticated keys can read nothing; the
      // app connects as the table owner, which bypasses RLS.
      for (const table of APP_TABLES) {
        await pool.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
      }
    } else {
      const db = await getSqliteDb();
      for (const stmt of SCHEMA_STATEMENTS) {
        db.exec(`${stmt};`);
      }
      ensureSqliteColumn(db, "assignments", "template_doc_url", "TEXT NOT NULL DEFAULT ''");
      ensureSqliteColumn(db, "assignments", "template_doc_title", "TEXT NOT NULL DEFAULT ''");
      ensureSqliteColumn(db, "assignments", "make_copy_per_student", "INTEGER NOT NULL DEFAULT 0");
      ensureSqliteColumn(db, "student_assignments", "student_doc_url", "TEXT NOT NULL DEFAULT ''");
      ensureSqliteColumn(db, "users", "disabled", "INTEGER NOT NULL DEFAULT 0");
      for (const [table, column, definition] of RL_COLUMNS) {
        ensureSqliteColumn(db, table, column, definition);
      }
      ensureSqliteColumn(
        db,
        "feedbacks",
        "feedback_file_id",
        "TEXT REFERENCES private_files(id) ON DELETE SET NULL"
      );
    }
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

export async function queryAll<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  await ensureDbReady();
  if (isPostgresMode()) {
    const pool = getPgPool();
    const res = await pool.query(toPostgresParams(sql), params);
    return res.rows as T[];
  }
  const db = await getSqliteDb();
  return db.prepare(sql).all(...params) as T[];
}

export async function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T | undefined> {
  await ensureDbReady();
  if (isPostgresMode()) {
    const pool = getPgPool();
    const res = await pool.query(toPostgresParams(sql), params);
    return (res.rows[0] as T | undefined) ?? undefined;
  }
  const db = await getSqliteDb();
  const row = db.prepare(sql).get(...params);
  return (row as T | undefined) ?? undefined;
}

export async function execute(
  sql: string,
  params: unknown[] = []
): Promise<{ changes: number }> {
  await ensureDbReady();
  if (isPostgresMode()) {
    const pool = getPgPool();
    const res = await pool.query(toPostgresParams(sql), params);
    return { changes: res.rowCount ?? 0 };
  }
  const db = await getSqliteDb();
  const res = db.prepare(sql).run(...params);
  return { changes: Number(res?.changes ?? 0) };
}

export type Statement = { sql: string; params: unknown[] };

/** Run several writes as one: either all of them are saved or none is. */
export async function transaction(statements: Statement[]): Promise<void> {
  await ensureDbReady();
  if (isPostgresMode()) {
    const client = await getPgPool().connect();
    try {
      await client.query("BEGIN");
      for (const s of statements) await client.query(toPostgresParams(s.sql), s.params);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
    return;
  }
  const db = await getSqliteDb();
  // No await between BEGIN and COMMIT: the one SQLite connection is shared.
  db.exec("BEGIN;");
  try {
    for (const s of statements) db.prepare(s.sql).run(...s.params);
    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
}
