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

/** Columns needed to give an already-given class assignment to a student who joins later. */
export const LATE_JOIN_ASSIGNMENT_COLUMNS =
  "id, title, template_doc_url, make_copy_per_student";

/** The Docs link for a student who joins the class after the assignment was given. */
export function lateJoinDocUrl(
  a: { title: string; template_doc_url: string; make_copy_per_student: number },
  studentName: string
): string {
  return studentDocUrl(
    a.template_doc_url || "",
    Number(a.make_copy_per_student) === 1,
    studentName,
    a.title
  );
}
