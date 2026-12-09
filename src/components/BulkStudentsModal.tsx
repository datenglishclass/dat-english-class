"use client";

import { useMemo, useState } from "react";
import { Download, Printer, X } from "lucide-react";
import { askConfirm } from "./ConfirmDialog";

type Row = { name: string; email: string; targetBand?: string };
type Result = {
  name: string;
  email: string;
  status: "created" | "enrolled" | "already" | "error";
  password?: string;
  error?: string;
};

const EMAIL_RE = /[^\s,;<>"']+@[^\s,;<>"']+\.[^\s,;<>"']+/;

/**
 * Accepts lines copied from Excel/Google Sheets (tab-separated) or typed as
 * "Name, email" / "Name email". Columns may be in any order; a header row is ignored.
 */
export function parseStudentList(text: string): { rows: Row[]; skipped: string[] } {
  const rows: Row[] = [];
  const skipped: string[] = [];
  let lineNo = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    lineNo += 1;
    const match = line.match(EMAIL_RE);
    if (!match) {
      // A header row ("Họ tên / Email") is expected; anything else is reported.
      const isHeader = lineNo === 1 && /e-?mail|họ.*tên|name/i.test(line);
      if (!isHeader) skipped.push(line.replace(/\t+/g, " · "));
      continue;
    }
    const email = match[0].toLowerCase();
    const cells = line.split(/	|,|;/).map((c) => c.trim());
    const at = cells.findIndex((c) => c.includes(match[0]));
    let band: string | undefined;
    const nameParts: string[] = [];
    cells.forEach((cell, i) => {
      const c = i === at ? cell.replace(match[0], " ").trim() : cell;
      if (!c) return;
      if (/^\d+(\.\d+)?$/.test(c)) {
        // Numbers after the email are the target band (6.5, 7); before it, "STT".
        if (i > at && /^\d(\.[05])?$/.test(c)) band = c;
        return;
      }
      nameParts.push(c);
    });
    const name = nameParts.join(" ").replace(/\s+/g, " ").trim();
    rows.push({ name, email, targetBand: band });
  }
  return { rows, skipped };
}

const STATUS_LABEL: Record<Result["status"], string> = {
  created: "Tạo mới",
  enrolled: "Đã có tài khoản, thêm vào lớp",
  already: "Đã ở trong lớp",
  error: "Lỗi",
};

function csvCell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function BulkStudentsModal({
  classId,
  className,
  onClose,
  onDone,
}: {
  classId: string;
  className: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const { rows, skipped } = useMemo(() => parseStudentList(text), [text]);

  async function submit() {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/classes/${classId}/students/bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ students: rows }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(json.error || "Không thêm được danh sách.");
      return;
    }
    setResults(json.results);
    onDone();
  }

  function downloadCsv() {
    if (!results) return;
    const lines = [
      ["Họ tên", "Email", "Mật khẩu", "Ghi chú"].join(","),
      ...results.map((r) =>
        [r.name, r.email, r.password ?? "", r.error ?? STATUS_LABEL[r.status]]
          .map(csvCell)
          .join(",")
      ),
    ];
    // BOM so Excel opens Vietnamese text correctly.
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `tai-khoan-${className.replace(/[^\p{L}\p{N}]+/gu, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function printSlips() {
    if (!results) return;
    const site = window.location.origin;
    const slips = results
      .filter((r) => r.password)
      .map(
        (r) => `<div class="slip"><b>${escapeHtml(r.name)}</b><br>Web: ${site}<br>Email: ${escapeHtml(
          r.email
        )}<br>Mật khẩu: <code>${escapeHtml(r.password!)}</code></div>`
      )
      .join("");
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Tài khoản ${escapeHtml(
      className
    )}</title><style>body{font:14px system-ui,sans-serif;margin:16px}h1{font-size:16px}
.slip{display:inline-block;width:46%;margin:0 2% 12px 0;padding:10px;border:1px dashed #999;line-height:1.6;vertical-align:top;break-inside:avoid}
code{font-size:15px;font-weight:700}</style><h1>DAT'S ENGLISH CLASS · ${escapeHtml(
      className
    )}</h1>${slips}<script>print()</script>`);
    w.document.close();
  }

  const created = results?.filter((r) => r.password).length ?? 0;

  // Passwords are shown only once: closing (X or Đóng) asks first.
  async function requestClose() {
    if (
      created > 0 &&
      !(await askConfirm({
        title: "Đã lưu mật khẩu chưa?",
        message: "Đóng bảng này rồi sẽ không xem lại được mật khẩu của các em.",
        confirmLabel: "Đã lưu, đóng",
        cancelLabel: "Quay lại",
      }))
    )
      return;
    onClose();
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#163242]/45 p-4 backdrop-blur-xs">
      <div className="card-soft w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#163242]">Thêm nhiều học sinh</h2>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Đóng"
            className="rounded-full p-1.5 text-[#527182] hover:bg-[#eef9f9] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!results ? (
          <>
            <p className="text-xs text-[#5c7b8c]">
              Chép hai cột <b>Họ tên</b> và <b>Email</b> từ Excel / Google Sheets rồi dán vào đây.
              Hoặc gõ mỗi em một dòng: <code>Nguyễn Gia Huy, huy@gmail.com</code>. Thêm cột band
              mục tiêu (VD 6.5) nếu muốn. Tối đa 80 em mỗi lần.
            </p>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={8}
              placeholder={"Nguyễn Gia Huy\thuy@gmail.com\nTrần Minh Anh\tanh@gmail.com"}
              className="pill-input w-full rounded-2xl px-3.5 py-2 font-mono text-xs"
            />
            {rows.length > 0 && (
              <div className="rounded-2xl border border-[#e3edf7] bg-white">
                <p className="border-b border-[#e3edf7] px-4 py-2 text-xs font-bold text-[#355464]">
                  Xem trước: {rows.length} học sinh
                </p>
                <ul className="max-h-48 overflow-y-auto divide-y divide-[#f0f4f8] text-xs">
                  {rows.map((r, i) => (
                    <li key={i} className="flex justify-between gap-2 px-4 py-1.5">
                      <span className={r.name.length < 2 ? "text-red-600" : "text-[#10243f]"}>
                        {r.name || "(thiếu họ tên)"}
                        {r.targetBand && <span className="text-[#5c7b8c]"> · band {r.targetBand}</span>}
                      </span>
                      <span className="text-[#5c7b8c]">{r.email}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {skipped.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
                <p className="font-bold">Bỏ qua {skipped.length} dòng không có email hợp lệ:</p>
                <ul className="mt-1 list-disc pl-4">
                  {skipped.slice(0, 10).map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </div>
            )}
            {error && <p className="text-xs font-bold text-red-600">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#cde6e8] px-4 py-2 text-xs font-bold text-[#527182] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy || rows.length === 0 || rows.length > 80}
                onClick={submit}
                className="btn-tangerine rounded-full px-5 py-2 text-xs font-extrabold disabled:opacity-60 cursor-pointer"
              >
                {busy ? "Đang thêm…" : `Thêm ${rows.length} học sinh`}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-[#163242]">
              Xong: tạo mới <b>{created}</b> tài khoản. Mật khẩu chỉ hiện ở đây một lần,{" "}
              <b>tải về hoặc in trước khi đóng</b>.
            </p>
            <div className="overflow-x-auto rounded-2xl border border-[#e3edf7] bg-white">
              <table className="w-full text-xs">
                <thead className="bg-[#f4f8fc] text-left text-[#355464]">
                  <tr>
                    <th className="px-3 py-2">Họ tên</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Mật khẩu</th>
                    <th className="px-3 py-2">Kết quả</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f4f8]">
                  {results.map((r, i) => (
                    <tr key={i}>
                      <td className="px-3 py-1.5">{r.name}</td>
                      <td className="px-3 py-1.5">{r.email}</td>
                      <td className="px-3 py-1.5 font-mono font-bold select-all">{r.password ?? ""}</td>
                      <td className={`px-3 py-1.5 ${r.status === "error" ? "text-red-600 font-bold" : "text-[#5c7b8c]"}`}>
                        {r.error ?? STATUS_LABEL[r.status]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={downloadCsv}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#d6e6fb] px-4 py-2 text-xs font-bold text-[#256fe5] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Tải bảng (Excel)
              </button>
              {created > 0 && (
                <button
                  type="button"
                  onClick={printSlips}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#d6e6fb] px-4 py-2 text-xs font-bold text-[#256fe5] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  In phiếu cắt rời
                </button>
              )}
              <button
                type="button"
                onClick={requestClose}
                className="btn-tangerine rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
