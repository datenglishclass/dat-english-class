"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { AlertTriangle } from "lucide-react";

/**
 * The app's own confirmation dialog, in place of the browser's
 * window.confirm / window.prompt. Mount <ConfirmHost /> once (root layout),
 * then anywhere: `if (!(await askConfirm({...}))) return;`
 */
export type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" = red button, focus starts on Hủy so Enter never deletes by accident */
  tone?: "danger" | "default";
  /** The person must type this word (e.g. XOA) before the confirm button works */
  requireText?: string;
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

let openDialog: ((p: Pending) => void) | null = null;

/** Strip Vietnamese marks so "xóa", "XÓA" and "XOA" all match "XOA". */
function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .trim()
    .toUpperCase();
}

export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (openDialog) {
      openDialog({ ...options, resolve });
      return;
    }
    // Host not mounted (should not happen): fall back to the browser dialog.
    const text = [options.title, options.message].filter(Boolean).join("\n\n");
    if (options.requireText) {
      const typed = window.prompt(`${text}\n\nGõ ${options.requireText} để xác nhận:`);
      resolve(normalize(typed ?? "") === normalize(options.requireText));
    } else {
      resolve(window.confirm(text));
    }
  });
}

export function ConfirmHost() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [typed, setTyped] = useState("");
  const current = useRef<Pending | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    openDialog = (p) => {
      current.current?.resolve(false);
      current.current = p;
      if (document.activeElement instanceof HTMLElement) {
        returnFocus.current = document.activeElement;
      }
      setTyped("");
      setPending(p);
    };
    return () => {
      openDialog = null;
    };
  }, []);

  useEffect(() => {
    if (!pending) return;
    const target = pending.requireText
      ? inputRef.current
      : pending.tone === "danger"
        ? cancelRef.current
        : confirmRef.current;
    target?.focus();
  }, [pending]);

  if (!pending) return null;

  const danger = pending.tone === "danger";
  const canConfirm =
    !pending.requireText || normalize(typed) === normalize(pending.requireText);

  function close(ok: boolean) {
    const p = current.current;
    current.current = null;
    setPending(null);
    p?.resolve(ok);
    returnFocus.current?.focus?.();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(false);
      return;
    }
    if (e.key !== "Tab" || !dialogRef.current) return;
    const focusables = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), input")
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#163242]/45 p-3 sm:p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close(false);
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={pending.message ? messageId : undefined}
        onKeyDown={onKeyDown}
        className="card-soft animate-dialog-in w-full max-w-md p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-start gap-3.5">
          {danger && (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0 space-y-1.5 pt-0.5">
            <h2 id={titleId} className="text-lg font-extrabold leading-snug text-[#163242]">
              {pending.title}
            </h2>
            {pending.message && (
              <p id={messageId} className="whitespace-pre-line text-sm leading-relaxed text-[#527182]">
                {pending.message}
              </p>
            )}
          </div>
        </div>

        {pending.requireText && (
          <label className="block space-y-1.5">
            <span className="block text-sm font-semibold text-[#163242]">
              Gõ <strong className="font-extrabold tracking-wide">{pending.requireText}</strong> để
              xác nhận
            </span>
            <input
              ref={inputRef}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && canConfirm) {
                  e.preventDefault();
                  close(true);
                }
              }}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="pill-input w-full px-4 py-2.5 text-base sm:text-sm font-bold tracking-wide text-[#163242]"
            />
          </label>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={() => close(false)}
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-full border border-[#d6e6fb] bg-white px-5 text-sm font-bold text-[#163242] transition hover:bg-[#f4f8fc] cursor-pointer"
          >
            {pending.cancelLabel ?? "Hủy"}
          </button>
          <button
            ref={confirmRef}
            type="button"
            disabled={!canConfirm}
            onClick={() => close(true)}
            className={
              danger
                ? "inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-full bg-red-600 px-5 text-sm font-extrabold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                : "btn-tangerine inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-full px-5 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            }
          >
            {pending.confirmLabel ?? "Đồng ý"}
          </button>
        </div>
      </div>
    </div>
  );
}
