import crypto from "node:crypto";
import { cookies } from "next/headers";
import { actingUser } from "./acting-user";
import { execute, queryOne } from "./db";
import type { SessionUser, UserRole } from "./types";

const SESSION_COOKIE_NAME = "dat_session";
const SESSION_TTL_DAYS = 14;

export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.trim()) return secret;
  if (process.env.NODE_ENV === "production" && process.env.VERCEL) {
    throw new Error("SESSION_SECRET chưa được đặt trên Vercel.");
  }
  return "dat-english-class-fallback-dev-secret-change-in-env";
}

/** Readable random password for accounts the teacher creates (no 0/o/1/l/i). */
export function generatePassword(length = 10): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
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
  const rawToken = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_DAYS * 86400 * 1000);

  await execute(
    "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
    [rawToken, userId, expires.toISOString(), now.toISOString()]
  );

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
      await execute("DELETE FROM sessions WHERE token = ?", [rawToken]);
    }
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  // Set only by the Claude connector, after it checked the teacher's token
  const acting = actingUser();
  if (acting) return acting;

  const cookieStore = await cookies();
  const val = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!val) return null;

  const rawToken = verifySignedToken(val);
  if (!rawToken) return null;

  const row = await queryOne<{
    id: string;
    email: string;
    name: string;
    role: UserRole;
    avatar_color: string;
    expires_at: string;
    disabled: number;
  }>(
    `SELECT u.id, u.email, u.name, u.role, u.avatar_color, s.expires_at, u.disabled
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ?`,
    [rawToken]
  );

  if (!row || Number(row.disabled) === 1) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await execute("DELETE FROM sessions WHERE token = ?", [rawToken]);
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

export async function assertTeacherOwnsClass(
  teacherId: string,
  classId: string
): Promise<boolean> {
  const row = await queryOne(
    "SELECT id FROM classes WHERE id = ? AND EXISTS (SELECT 1 FROM users tu WHERE tu.id = ? AND tu.role = 'teacher' AND tu.disabled = 0)",
    [classId, teacherId]
  );
  return Boolean(row);
}

export async function assertStudentInClass(
  studentId: string,
  classId: string
): Promise<boolean> {
  const row = await queryOne(
    "SELECT id FROM class_enrollments WHERE class_id = ? AND student_id = ?",
    [classId, studentId]
  );
  return Boolean(row);
}

export async function getAuthorizedStudentAssignment(
  user: SessionUser,
  studentAssignmentId: string
): Promise<
  | {
      id: string;
      assignment_id: string;
      student_id: string;
      class_id: string;
      status: string;
      teacher_id: string;
    }
  | null
> {
  const row = await queryOne<{
    id: string;
    assignment_id: string;
    student_id: string;
    class_id: string;
    status: string;
    teacher_id: string;
  }>(
    `SELECT sa.id, sa.assignment_id, sa.student_id, sa.class_id, sa.status, c.teacher_id
     FROM student_assignments sa
     JOIN classes c ON c.id = sa.class_id
     WHERE sa.id = ?`,
    [studentAssignmentId]
  );

  if (!row) return null;
  if (user.role === "teacher") return row;
  if (user.role === "student" && row.student_id === user.id) return row;
  return null;
}

/** The main teacher (created from TEACHER_EMAIL) manages co-teacher accounts. */
export const MAIN_TEACHER_ID = "teacher-dat";

export function isMainTeacher(user: { id: string; role: string } | null): boolean {
  return Boolean(user && user.role === "teacher" && user.id === MAIN_TEACHER_ID);
}
