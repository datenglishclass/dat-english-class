"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { askConfirm, type ConfirmOptions } from "./ConfirmDialog";

/**
 * Quiet, out-of-the-way home for an irreversible action (delete a class,
 * remove a student). Sits at the bottom of a page, away from everyday
 * buttons, so it is never one slip of the thumb away.
 */
export function DangerZone({
  title,
  description,
  buttonLabel,
  confirm,
  onConfirm,
}: {
  title: string;
  description: string;
  buttonLabel: string;
  /** What the confirmation dialog asks before anything is deleted */
  confirm: ConfirmOptions;
  /** Do the deletion; return an error text or null. */
  onConfirm: () => Promise<string | null>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  return (
    <section className="rounded-3xl border border-red-200 bg-white/70 p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="max-w-xl">
          <h2 className="text-sm font-extrabold text-red-800">{title}</h2>
          <p className="mt-1 text-sm text-[#5c6b7a] leading-relaxed">{description}</p>
          {error && <p className="mt-2 text-sm font-bold text-red-700">{error}</p>}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setError("");
            if (!(await askConfirm({ tone: "danger", ...confirm }))) return;
            setBusy(true);
            const message = await onConfirm();
            setBusy(false);
            if (message) setError(message);
          }}
          className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-red-300 bg-white px-5 text-sm font-bold text-red-700 transition hover:bg-red-50 hover:border-red-400 disabled:opacity-60 cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
          {busy ? "Đang xóa..." : buttonLabel}
        </button>
      </div>
    </section>
  );
}
