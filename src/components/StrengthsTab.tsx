"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { StrengthsResponse } from "@/lib/ielts-strengths";

type SkillFilter = "all" | "listening" | "reading";

const SKILL_TXT = { listening: "Listening", reading: "Reading" } as const;

function barColor(p: number) {
  if (p < 50) return "#d9622b";
  if (p < 70) return "#e8a33d";
  return "#2ec4b6";
}

function Delta({ now, prev }: { now: number | null; prev: number | null }) {
  if (now == null || prev == null) return <span className="text-[#4c6b7c]">chưa đủ số liệu để so sánh</span>;
  const d = now - prev;
  if (d === 0) return <span className="text-[#4c6b7c]">bằng khoảng trước</span>;
  return d > 0 ? (
    <span className="text-[#1f7a4c]">▲ {d} điểm so với khoảng trước</span>
  ) : (
    <span className="text-[#b4451a]">▼ {-d} điểm so với khoảng trước</span>
  );
}

export function StrengthsTab({ classId, onAssignRl }: { classId: string; onAssignRl: () => void }) {
  const [weeks, setWeeks] = useState(4);
  const [skill, setSkill] = useState<SkillFilter>("all");
  const [data, setData] = useState<StrengthsResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    fetch(`/api/classes/${classId}/strengths?weeks=${weeks}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!live) return;
        if (!r.ok || !j) setError(j?.error || "Không tải được bảng mạnh/yếu.");
        else setData(j as StrengthsResponse);
      })
      .catch(() => live && setError("Không kết nối được máy chủ."))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [classId, weeks]);

  const types = useMemo(() => (data?.types || []).filter((t) => skill === "all" || t.skill === skill), [data, skill]);
  const period = weeks === 52 ? "cả khoá" : `${weeks} tuần`;

  if (loading && !data) return <p className="py-10 text-center text-sm text-[#4c6b7c]" role="status">Đang tổng hợp kết quả Reading/Listening…</p>;
  if (error) return <p className="rounded-2xl border border-[#f3c9b8] bg-[#fff4ef] p-4 text-sm text-[#9a3412]" role="alert">{error}</p>;
  if (!data) return null;

  return (
    <div className="space-y-5">
      {!data.linked && (
        <p className="rounded-2xl border border-[#f3d9a4] bg-[#fff7e6] p-4 text-sm text-[#7a4a00]">
          Lớp chưa nối với IELTS DAT English nên chưa có kết quả Reading/Listening. Nối lớp ở tab Tiến độ giáo trình → Reading/Listening.
          Bảng dưới chỉ có band Writing/Speaking.
        </p>
      )}
      {data.bridgeError && (
        <p className="rounded-2xl border border-[#f3c9b8] bg-[#fff4ef] p-4 text-sm text-[#9a3412]" role="alert">
          {data.bridgeError}
        </p>
      )}
      {data.linked && !data.bridgeError && !data.hasTypeData && (
        <p className="rounded-2xl border border-[#d4ecec] bg-white p-4 text-sm text-[#4c6b7c]">
          Chưa có điểm theo dạng câu trong {period}. Cần hai điều: học sinh làm bài trên IELTS DAT English, và máy chủ IELTS đã chạy tệp
          <code className="mx-1 rounded bg-[#eef7f7] px-1">server/cau-noi-dat-v2-dang-cau.sql</code>.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div role="radiogroup" aria-label="Kỹ năng" className="inline-flex rounded-full border border-[#d4ecec] bg-white p-1">
          {(["all", "listening", "reading"] as SkillFilter[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={skill === k}
              onClick={() => setSkill(k)}
              className={`min-h-[40px] rounded-full px-4 text-sm font-bold transition ${
                skill === k ? "bg-[#163242] text-white" : "text-[#4c6b7c] hover:text-[#163242]"
              }`}
            >
              {k === "all" ? "Tất cả" : SKILL_TXT[k]}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-[#4c6b7c]">
          Khoảng
          <select
            value={weeks}
            onChange={(e) => setWeeks(Number(e.target.value))}
            className="min-h-[44px] rounded-xl border border-[#d4ecec] bg-white px-3 text-sm font-bold text-[#163242]"
          >
            <option value={4}>4 tuần gần nhất</option>
            <option value={8}>8 tuần</option>
            <option value={52}>Cả khoá (12 tháng)</option>
          </select>
        </label>
        {loading && <span className="text-sm text-[#4c6b7c]" role="status">Đang tải…</span>}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-3xl border border-[#d4ecec] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-[#4c6b7c]">Bài R/L mới nhất</p>
          {data.latest ? (
            <>
              <p className="mt-1 text-3xl font-extrabold text-[#163242]">
                {data.latest.done}/{data.latest.total} em
              </p>
              <p className="text-sm text-[#4c6b7c]">đã xong · {data.latest.title}</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-[#4c6b7c]">Chưa giao bài Reading/Listening nào.</p>
          )}
        </div>
        {(["listening", "reading"] as const).map((sk) => (
          <div key={sk} className="rounded-3xl border border-[#d4ecec] bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-[#4c6b7c]">
              {SKILL_TXT[sk]} · {period}
            </p>
            <p className="mt-1 text-3xl font-extrabold text-[#163242]">
              {data.skills[sk].now == null ? "—" : `${data.skills[sk].now}% đúng`}
            </p>
            <p className="text-sm">
              {data.skills[sk].questions ? <Delta now={data.skills[sk].now} prev={data.skills[sk].prev} /> : <span className="text-[#4c6b7c]">chưa có bài làm</span>}
            </p>
          </div>
        ))}
      </div>

      <section className="rounded-3xl border border-[#d4ecec] bg-white p-5">
        <h2 className="text-lg font-extrabold text-[#163242]">Dạng câu cả lớp hay sai</h2>
        <p className="mb-3 text-sm text-[#4c6b7c]">Gộp bài tuần và đề làm trên IELTS DAT English trong {period}. Xếp từ yếu nhất.</p>
        {types.length === 0 ? (
          <p className="py-4 text-sm text-[#4c6b7c]">Chưa có số liệu.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="text-left text-xs font-bold text-[#4c6b7c]">
                  <th scope="col" className="w-[32%] border-b border-[#e6f2f2] bg-[#f6fbfb] px-3 py-2">Dạng câu</th>
                  <th scope="col" className="w-[14%] border-b border-[#e6f2f2] bg-[#f6fbfb] px-3 py-2">Kỹ năng</th>
                  <th scope="col" className="w-[14%] border-b border-[#e6f2f2] bg-[#f6fbfb] px-3 py-2">Số câu đã làm</th>
                  <th scope="col" className="w-[26%] border-b border-[#e6f2f2] bg-[#f6fbfb] px-3 py-2">Tỉ lệ đúng</th>
                  <th scope="col" className="w-[14%] border-b border-[#e6f2f2] bg-[#f6fbfb] px-3 py-2">Em yếu dạng này</th>
                </tr>
              </thead>
              <tbody>
                {types.map((t) => (
                  <tr key={`${t.skill}|${t.key}`}>
                    <th scope="row" className="border-b border-[#eef5f5] px-3 py-3 text-left font-bold text-[#163242]">{t.label}</th>
                    <td className="border-b border-[#eef5f5] px-3 py-3 text-[#4c6b7c]">{SKILL_TXT[t.skill]}</td>
                    <td className="border-b border-[#eef5f5] px-3 py-3 text-[#4c6b7c]">{t.total}</td>
                    <td className="border-b border-[#eef5f5] px-3 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#e6f2f2]" aria-hidden="true">
                          <div className="h-full rounded-full" style={{ width: `${t.pct}%`, background: barColor(t.pct) }} />
                        </div>
                        <b className="w-10 text-right text-[#163242]">{t.pct}%</b>
                      </div>
                    </td>
                    <td className="border-b border-[#eef5f5] px-3 py-3 text-[#4c6b7c]">{t.weakStudents ? `${t.weakStudents} em` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-start gap-5">
        <section className="min-w-0 flex-[1_1_360px] rounded-3xl border border-[#d4ecec] bg-white p-5">
          <h2 className="mb-3 text-lg font-extrabold text-[#163242]">Cần chú ý</h2>
          {data.attention.length === 0 ? (
            <p className="text-sm text-[#4c6b7c]">Không em nào cần chú ý trong {period}.</p>
          ) : (
            <ul className="space-y-3">
              {data.attention.map((a) => (
                <li key={a.studentId} className="flex items-center gap-3 rounded-2xl bg-[#fff4ef] p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-[#163242]">{a.name}</p>
                    <p className="text-sm text-[#4c6b7c]">{a.reason}</p>
                  </div>
                  {a.action === "message" ? (
                    <Link href={`/teacher/messages?class=${classId}&s=${a.studentId}`} className="inline-flex min-h-[44px] items-center rounded-xl border border-[#d4ecec] bg-white px-3 text-sm font-bold text-[#163242] hover:border-[#2ec4b6]">
                      Nhắn em
                    </Link>
                  ) : a.action === "assign" ? (
                    <button type="button" onClick={onAssignRl} className="inline-flex min-h-[44px] items-center rounded-xl border border-[#d4ecec] bg-white px-3 text-sm font-bold text-[#163242] hover:border-[#2ec4b6]">
                      Giao bài luyện
                    </button>
                  ) : (
                    <Link href={`/teacher/classes/${classId}/students/${a.studentId}`} className="inline-flex min-h-[44px] items-center rounded-xl border border-[#d4ecec] bg-white px-3 text-sm font-bold text-[#163242] hover:border-[#2ec4b6]">
                      Xem hồ sơ
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="min-w-0 flex-[999_1_560px] rounded-3xl border border-[#d4ecec] bg-white p-5">
          <h2 className="text-lg font-extrabold text-[#163242]">Từng em</h2>
          <p className="mb-3 text-sm text-[#4c6b7c]">% câu đúng trong {period}. Writing/Speaking là band của lần chấm gần nhất. Bấm tên để mở hồ sơ.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="text-left text-xs font-bold text-[#4c6b7c]">
                  <th scope="col" className="w-[24%] border-b border-[#e6f2f2] bg-[#f6fbfb] px-3 py-2">Học sinh</th>
                  <th scope="col" className="w-[13%] border-b border-[#e6f2f2] bg-[#f6fbfb] px-3 py-2">Listening</th>
                  <th scope="col" className="w-[13%] border-b border-[#e6f2f2] bg-[#f6fbfb] px-3 py-2">Reading</th>
                  <th scope="col" className="w-[28%] border-b border-[#e6f2f2] bg-[#f6fbfb] px-3 py-2">Dạng yếu nhất</th>
                  <th scope="col" className="w-[11%] border-b border-[#e6f2f2] bg-[#f6fbfb] px-3 py-2">Writing</th>
                  <th scope="col" className="w-[11%] border-b border-[#e6f2f2] bg-[#f6fbfb] px-3 py-2">Speaking</th>
                </tr>
              </thead>
              <tbody>
                {data.students.map((s) => (
                  <tr key={s.id}>
                    <th scope="row" className="border-b border-[#eef5f5] px-3 py-3 text-left">
                      <Link href={`/teacher/classes/${classId}/students/${s.id}`} className="font-bold text-[#163242] underline-offset-2 hover:underline">
                        {s.name}
                      </Link>
                    </th>
                    <td className={`border-b border-[#eef5f5] px-3 py-3 ${s.listeningDrop ? "font-bold text-[#b4451a]" : "text-[#163242]"}`}>
                      {s.listening == null ? "—" : `${s.listening}%${s.listeningDrop ? " ▼" : ""}`}
                    </td>
                    <td className={`border-b border-[#eef5f5] px-3 py-3 ${s.readingDrop ? "font-bold text-[#b4451a]" : "text-[#163242]"}`}>
                      {s.reading == null ? "—" : `${s.reading}%${s.readingDrop ? " ▼" : ""}`}
                    </td>
                    <td className="border-b border-[#eef5f5] px-3 py-3 text-[#4c6b7c]">
                      {s.weakest ? `${s.weakest.label} (${s.weakest.pct}%)` : "—"}
                    </td>
                    <td className="border-b border-[#eef5f5] px-3 py-3 text-[#163242]">{s.writing ?? "—"}</td>
                    <td className="border-b border-[#eef5f5] px-3 py-3 text-[#163242]">{s.speaking ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
