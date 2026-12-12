import { z } from "zod";

/** Link to the worksheet: empty, or a web address (never javascript: and the like). */
export const docUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v));

/** Name shown for the document when the teacher did not give one. */
export function autoDocTitle(assignmentTitle: string): string {
  return `${assignmentTitle} (Google Docs)`;
}

function buildStudentCopyUrl(
  templateUrl: string,
  studentName: string,
  assignmentTitle: string
): string {
  const trimmed = templateUrl.trim();
  if (!trimmed) return "";
  const copyTitle = encodeURIComponent(`${studentName} - ${assignmentTitle}`);
  const gdocMatch = /^(https:\/\/docs\.google\.com\/document\/d\/[a-zA-Z0-9_-]+)/.exec(
    trimmed
  );
  if (gdocMatch) {
    return `${gdocMatch[1]}/copy?title=${copyTitle}`;
  }
  return trimmed;
}

/** The link one student opens: their own "make a copy" link, or the shared document. */
export function studentDocUrl(
  templateUrl: string,
  makeCopy: boolean,
  studentName: string,
  assignmentTitle: string
): string {
  return makeCopy
    ? buildStudentCopyUrl(templateUrl, studentName, assignmentTitle)
    : templateUrl.trim();
}
