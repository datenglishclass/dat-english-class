import crypto from "node:crypto";
import path from "node:path";
import { getSessionSecret } from "./auth";
import { deletePrivateFile, getStoredFileSize } from "./storage";

export type UploadPurpose = "submission" | "feedback" | "message";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25MB

export type ResolvedUpload = {
  storageKey: string;
  name: string;
  mimeType: string;
  size: number;
};

type Ticket = { k: string; n: string; t: string; sig: string };

export function makeStorageKey(purpose: UploadPurpose, fileName: string): string {
  const fallback = purpose === "feedback" ? ".docx" : purpose === "message" ? ".bin" : ".webm";
  const ext = path.extname(fileName || fallback) || fallback;
  const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10) || fallback;
  const prefix = purpose === "feedback" ? "fb-" : purpose === "message" ? "msg/" : "";
  return `${prefix}${crypto.randomUUID()}${safeExt}`;
}

function sign(parts: string[]): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(parts.join("\u0000"))
    .digest("hex");
}

function ticketParts(
  t: Omit<Ticket, "sig">,
  studentAssignmentId: string,
  userId: string,
  purpose: UploadPurpose
): string[] {
  return ["upload-v1", t.k, t.n, t.t, studentAssignmentId, userId, purpose];
}

/** Ticket the browser hands back after uploading straight to Storage. */
export function issueUploadTicket(
  storageKey: string,
  fileName: string,
  mimeType: string,
  studentAssignmentId: string,
  userId: string,
  purpose: UploadPurpose
): string {
  const base = { k: storageKey, n: fileName.slice(0, 200), t: mimeType.slice(0, 120) };
  const sig = sign(ticketParts(base, studentAssignmentId, userId, purpose));
  return JSON.stringify({ ...base, sig });
}

/**
 * Checks a ticket was issued to this user for this assignment and purpose,
 * and that the file really landed in storage within the size limit.
 */
export async function resolveUploadTicket(
  raw: string,
  studentAssignmentId: string,
  userId: string,
  purpose: UploadPurpose
): Promise<ResolvedUpload | { error: string }> {
  let t: Ticket;
  try {
    t = JSON.parse(raw);
  } catch {
    return { error: "Thông tin tệp tải lên không hợp lệ." };
  }
  if (!t || typeof t.k !== "string" || typeof t.sig !== "string") {
    return { error: "Thông tin tệp tải lên không hợp lệ." };
  }
  const expected = sign(ticketParts(t, studentAssignmentId, userId, purpose));
  const a = Buffer.from(String(t.sig), "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { error: "Thông tin tệp tải lên không hợp lệ." };
  }
  const size = await getStoredFileSize(t.k);
  if (size == null) {
    return { error: "Chưa thấy tệp trên kho lưu trữ — vui lòng tải lại." };
  }
  if (size > MAX_UPLOAD_BYTES) {
    await deletePrivateFile(t.k).catch(() => {});
    return { error: "Tệp vượt quá giới hạn 25MB." };
  }
  return {
    storageKey: t.k,
    name: t.n || t.k,
    mimeType: t.t || "application/octet-stream",
    size,
  };
}
