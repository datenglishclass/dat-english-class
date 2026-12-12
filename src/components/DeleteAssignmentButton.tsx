"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { askConfirm } from "./ConfirmDialog";

/**
 * Deletes an assignment given by mistake. Nobody has worked on it: one plain
 * confirmation. Someone has: the teacher must type XOA, because the work goes too.
 */
export function DeleteAssignmentButton({
  assignmentId,
  title,
  assignedCount,
  workCount,
  onDeleted,
}: {
  assignmentId: string;
  title: string;
  assignedCount: number;
  /** Students who already submitted, as far as this page knows */
  workCount: number;
  onDeleted: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function confirmWithWork(count: number) {
    return askConfirm({
      tone: "danger",
      title: `Xóa bài "${title}"?`,
      message: `${count} học sinh đã nộp bài hoặc đã có feedback. Bài nộp, file ghi âm và feedback của bài này sẽ bị xóa theo. Không khôi phục được.`,
      confirmLabel: "Xóa bài tập",
      requireText: "XOA",
    });
  }

  function send(withWork: boolean) {
    return fetch(`/api/assignments/${assignmentId}${withWork ? "?withWork=1" : ""}`, {
      method: "DELETE",
    }).catch(() => null);
  }

  async function remove() {
    setError("");
    const ok =
      workCount > 0
        ? await confirmWithWork(workCount)
        : await askConfirm({
            tone: "danger",
            title: `Xóa bài "${title}"?`,
            message: `Bài sẽ biến mất ở ${assignedCount} học sinh được giao. Chưa em nào nộp. Không khôi phục được.`,
            confirmLabel: "Xóa bài tập",
          });
    if (!ok) return;

    setBusy(true);
    let res = await send(workCount > 0);
    if (res?.status === 409) {
      // Someone submitted after this page was loaded: ask again with the facts.
      const { withWork } = await res.json();
      if (!(await confirmWithWork(withWork))) {
        setBusy(false);
        return;
      }
      res = await send(true);
    }
    if (res?.ok || res?.status === 404) {
      await onDeleted();
    } else {
      setError("Chưa xóa được. Kiểm tra mạng rồi thử lại.");
    }
    setBusy(false);
  }

  return (
    <div className="shrink-0">
      <button
        type="button"
        onClick={remove}
        disabled={busy}
        aria-label={`Xóa bài tập ${title}`}
        className="inline-flex min-h-11 sm:min-h-9 items-center gap-1.5 rounded-full border border-red-200 bg-white px-3.5 text-xs font-bold text-red-700 transition hover:border-red-400 hover:bg-red-50 disabled:opacity-60 cursor-pointer"
      >
        <Trash2 className="h-3.5 w-3.5" />
        {busy ? "Đang xóa…" : "Xóa bài"}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs font-bold text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
