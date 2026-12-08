import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";
import type { SessionUser, UserRole } from "./types";

const SESSION_COOKIE_NAME = "dat_session";
const SESSION_TTL_DAYS = 14;

function getSessionSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    "dat-english-class-fallback-dev-secret-change-in-env"
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function signToken(rawToken: string): string {
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(rawToken)
    .digest("hex");
  return `${rawToken}.${sig}`;
}

function verifySignedToken(cookieValue: string): string | null {
  const dotIdx = cookieValue.lastIndexOf(".");
  if (dotIdx <= 0) return null;
  const rawToken = cookieValue.slice(0, dotIdx);
  const providedSig = cookieValue.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(rawToken)
    .digest("hex");
  const a = Buffer.from(providedSig, "hex");
  const b = Buffer.from(expectedSig, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return rawToken;
}

export async function createSession(userId: string): Promise<string> {
  const db = getDb();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_DAYS * 86400 * 1000);

  db.prepare(
    "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).run(rawToken, userId, expires.toISOString(), now.toISOString());

  const signed = signToken(rawToken);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
  return signed;
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const val = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (val) {
    const rawToken = verifySignedToken(val);
    if (rawToken) {
      const db = getDb();
      db.prepare("DELETE FROM sessions WHERE token = ?").run(rawToken);
    }
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const val = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!val) return null;

  const rawToken = verifySignedToken(val);
  if (!rawToken) return null;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role, u.avatar_color, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(rawToken) as
    | {
        id: string;
        email: string;
        name: string;
        role: UserRole;
        avatar_color: string;
        expires_at: string;
      }
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(rawToken);
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    avatarColor: row.avatar_color,
  };
}

export function assertTeacherOwnsClass(
  teacherId: string,
  classId: string
): boolean {
  const db = getDb();
  const row = db
    .prepare("SELECT id FROM classes WHERE id = ? AND teacher_id = ?")
    .get(classId, teacherId);
  return Boolean(row);
}

export function assertStudentInClass(
  studentId: string,
  classId: string
): boolean {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT id FROM class_enrollments WHERE class_id = ? AND student_id = ?"
    )
    .get(classId, studentId);
  return Boolean(row);
}

export function getAuthorizedStudentAssignment(
  user: SessionUser,
  studentAssignmentId: string
):
  | {
      id: string;
      assignment_id: string;
      student_id: string;
      class_id: string;
      status: string;
      teacher_id: string;
    }
  | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT sa.id, sa.assignment_id, sa.student_id, sa.class_id, sa.status, c.teacher_id
       FROM student_assignments sa
       JOIN classes c ON c.id = sa.class_id
       WHERE sa.id = ?`
    )
    .get(studentAssignmentId) as
    | {
        id: string;
        assignment_id: string;
        student_id: string;
        class_id: string;
        status: string;
        teacher_id: string;
      }
    | undefined;

  if (!row) return null;
  if (user.role === "teacher" && row.teacher_id === user.id) return row;
  if (user.role === "student" && row.student_id === user.id) return row;
  return null;
}
