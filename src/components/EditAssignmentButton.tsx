"use client";

import { useId, useRef, useState } from "react";
import { Pencil } from "lucide-react";

/**
 * Fixes an assignment already given: title, prompt, Part/Task, deadline and the
 * Google Docs link. What students handed in stays as it is. The form is a native <dialog>, so focus stays
 * inside and Esc closes it.
 */
export function EditAssignmentButton({
  assignmentId,
  title,
  onSaved,
}: {
  assignmentId: string;
  title: string;
  onSaved: (saved: {
    title: string;
    dueDate: string | null;
    partOrTask: string;
  }) => void | Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [opening, setOpening] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    title: "",
    prompt: "",
    dueDate: "",
    partOrTask: "",
    docUrl: "",
    docTitle: "",
    makeCopy: true,
    notify: false,
  });
  const [partOptions, setPartOptions] = useState<string[]>([]);
  const [ielts, setIelts] = useState(false);

  async function open() {
    setOpening(true);
    setLoadError("");
    setError("");
    const res = await fetch(`/api/assignments/${assignmentId}`, { cache: "no-store" }).catch(
      () => null
    );
    const json = await res?.json().catch(() => null);
    setOpening(false);
    if (!res?.ok || !json) {
      setLoadError(json?.error || "Chưa mở được. Kiểm tra mạng rồi thử lại.");
      return;
    }
    setForm({
      title: json.title,
      prompt: json.prompt,
      dueDate: json.dueDate ?? "",
      partOrTask: json.partOrTask,
      docUrl: json.docUrl,
      docTitle: json.docTitle,
      makeCopy: json.makeCopy,
      notify: false,
    });
    setPartOptions(json.partOptions);
    setIelts(Boolean(json.ielts));
    dialogRef.current?.showModal();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch(`/api/assignments/${assignmentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, dueDate: form.dueDate || null }),
    }).catch(() => null);
    const json = await res?.json().catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      setError(json?.error || "Chưa lưu được. Kiểm tra mạng rồi thử lại.");
      return;
    }
    dialogRef.current?.close();
    await onSaved({ title: json.title, dueDate: json.dueDate, partOrTask: json.partOrTask });
  }

  const label = "mb-1.5 block text-sm font-bold text-[#163242]";
  const input = "pill-input w-full px-4 py-2.5 text-base sm:text-sm text-[#163242]";

  return (
    <div className="shrink-0">
      <button
        type="button"
        onClick={open}
        disabled={opening}
        aria-label={`Sửa bài tập ${title}`}
        className="inline-flex min-h-11 sm:min-h-9 items-center gap-1.5 rounded-full border border-[#cde6e8] bg-white px-3.5 text-xs font-bold text-[#163242] transition hover:border-[#2ec4b6] disabled:opacity-60 cursor-pointer"
      >
        <Pencil className="h-3.5 w-3.5" />
        {opening ? "Đang mở…" : "Sửa bài"}
      </button>
      {loadError && (
        <p role="alert" className="mt-1 text-xs font-bold text-red-700">
          {loadError}
        </p>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-heading`}
        className="card-soft m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-xl overflow-y-auto p-5 sm:p-6 backdrop:bg-[#163242]/45"
      >
        <form onSubmit={save} className="space-y-4">
          <div>
            <h2 id={`${id}-heading`} className="text-lg font-extrabold text-[#163242]">
              Sửa bài tập đã giao
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#527182]">
              Áp dụng cho mọi em được giao bài này. Bài đã nộp và feedback giữ nguyên.
            </p>
          </div>
          <div>
            <label htmlFor={`${id}-title`} className={label}>
              Tiêu đề
            </label>
            <input
              id={`${id}-title`}
              required
              minLength={2}
              maxLength={200}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={input}
            />
          </div>
          <div>
            <label htmlFor={`${id}-prompt`} className={label}>
              {ielts ? "Lời dặn (không bắt buộc)" : "Đề bài"}
            </label>
            <textarea
              id={`${id}-prompt`}
              required={!ielts}
              minLength={ielts ? undefined : 3}
              rows={ielts ? 3 : 7}
              value={form.prompt}
              onChange={(e) => setForm({ ...form, prompt: e.target.value })}
              className={`${input} leading-relaxed`}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {!ielts && (
            <div>
              <label htmlFor={`${id}-part`} className={label}>
                Part / Task
              </label>
              <select
                id={`${id}-part`}
                value={form.partOrTask}
                onChange={(e) => setForm({ ...form, partOrTask: e.target.value })}
                className={`${input} bg-white`}
              >
                {partOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            )}
            <div>
              <label htmlFor={`${id}-due`} className={label}>
                Hạn nộp <span className="font-medium text-[#527182]">(không bắt buộc)</span>
              </label>
              <input
                id={`${id}-due`}
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className={input}
              />
            </div>
          </div>
          {!ielts && (
          <div>
            <label htmlFor={`${id}-doc`} className={label}>
              Link Google Docs{" "}
              <span className="font-medium text-[#527182]">(không bắt buộc)</span>
            </label>
            <input
              id={`${id}-doc`}
              type="url"
              value={form.docUrl}
              onChange={(e) => setForm({ ...form, docUrl: e.target.value })}
              placeholder="https://docs.google.com/document/d/..."
              className={input}
            />
          </div>
          )}
          {!ielts && form.docUrl.trim() && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={`${id}-mode`} className={label}>
                  Học sinh nhận
                </label>
                <select
                  id={`${id}-mode`}
                  value={form.makeCopy ? "copy" : "view"}
                  onChange={(e) => setForm({ ...form, makeCopy: e.target.value === "copy" })}
                  className={`${input} bg-white`}
                >
                  <option value="copy">Bản sao riêng mỗi em</option>
                  <option value="view">Chung một tệp để xem</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${id}-docname`} className={label}>
                  Tên hiển thị của tệp
                </label>
                <input
                  id={`${id}-docname`}
                  maxLength={200}
                  value={form.docTitle}
                  onChange={(e) => setForm({ ...form, docTitle: e.target.value })}
                  placeholder="Tự lấy theo tiêu đề"
                  className={input}
                />
              </div>
            </div>
          )}
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-[#163242] cursor-pointer">
            <input
              type="checkbox"
              checked={form.notify}
              onChange={(e) => setForm({ ...form, notify: e.target.checked })}
              className="h-5 w-5 shrink-0 accent-[#0f766e]"
            />
            Gửi thông báo cho các em chưa nộp hoặc đang phải sửa bài
          </label>
          {error && (
            <p role="alert" className="text-sm font-bold text-red-700">
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-full border border-[#d6e6fb] bg-white px-5 text-sm font-bold text-[#163242] transition hover:bg-[#f4f8fc] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-tangerine inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-full px-5 text-sm font-extrabold disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Đang lưu…" : "Lưu thay đổi"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
