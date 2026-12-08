"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Plus,
  Users,
  X,
} from "lucide-react";
import { LessonStatusBadge } from "./StatusBadge";

interface ClassSummary {
  id: string;
  name: string;
  target_band: string | null;
  schedule_label: string;
  invite_code: string;
  curriculum_name: string | null;
  curriculum_is_demo: number;
  student_count: number;
  total_lessons: number;
  taught_lessons: number;
  review_count: number;
  pending_action_count: number;
  lastTaught: {
    id: string;
    order_index: number;
    title: string;
    status: string;
    taught_date: string | null;
  } | null;
  nextLesson: {
    id: string;
    order_index: number;
    title: string;
    status: string;
  } | null;
}

interface CurriculumOption {
  id: string;
  name: string;
  is_demo: number;
  lesson_count: number;
}

export function TeacherClassesView() {
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [curriculums, setCurriculums] = useState<CurriculumOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState("");
  const [curriculumId, setCurriculumId] = useState("");
  const [targetBand, setTargetBand] = useState("6.5");
  const [scheduleLabel, setScheduleLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  async function loadAll() {
    setLoading(true);
    const [cRes, curRes] = await Promise.all([
      fetch("/api/classes"),
      fetch("/api/curriculums"),
    ]);
    if (cRes.ok) {
      const data = await cRes.json();
      setClasses(data.classes || []);
    }
    if (curRes.ok) {
      const data = await curRes.json();
      const list = data.curriculums || [];
      setCurriculums(list);
      if (list.length > 0 && !curriculumId) {
        setCurriculumId(list[0].id);
      }
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError("");
    const res = await fetch("/api/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        curriculumId: curriculumId || null,
        targetBand: targetBand || null,
        scheduleLabel,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Không thể tạo lớp.");
      setCreating(false);
      return;
    }
    setName("");
    setScheduleLabel("");
    setShowCreate(false);
    setCreating(false);
    await loadAll();
  }

  return (
    <div className="space-y-6">
      {/* Top banner */}
      <div className="hero-aqua-gradient rounded-3xl p-6 sm:p-7 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-white/90">
            Quản lý lớp học IELTS
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            Danh sách lớp đang dạy
          </h1>
          <p className="text-sm text-white/90 font-medium mt-1">
            Mở từng lớp để xem buổi vừa dạy, nội dung cần ôn lại và bài cần chấm ngay.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/teacher/curriculums"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-4 py-2.5 text-sm font-bold text-[#163242] shadow-sm hover:bg-white transition"
          >
            <BookOpen className="h-4 w-4 text-[#2ec4b6]" />
            Quản lý Curriculum
          </Link>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-tangerine inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-extrabold cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Tạo lớp mới
          </button>
        </div>
      </div>

      {/* Create class modal/panel */}
      {showCreate && (
        <div className="card-soft p-6 border-2 border-[#38c6bd]/50">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-extrabold text-[#163242]">
              Tạo lớp học mới
            </h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-full p-1.5 text-[#527182] hover:bg-[#eef9f9] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <form
            onSubmit={handleCreateClass}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            <div>
              <label className="block text-xs font-bold text-[#355464] mb-1">
                Tên lớp học *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: IELTS 6.5 Foundation · T2/T6"
                className="pill-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#355464] mb-1">
                Chọn Curriculum dùng cho lớp
              </label>
              <select
                value={curriculumId}
                onChange={(e) => setCurriculumId(e.target.value)}
                className="pill-input w-full px-3.5 py-2.5 text-sm bg-white"
              >
                <option value="">-- Chưa gắn curriculum --</option>
                {curriculums.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.lesson_count} buổi)
                    {c.is_demo ? " [Demo]" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#355464] mb-1">
                Band mục tiêu (không bắt buộc)
              </label>
              <input
                type="text"
                value={targetBand}
                onChange={(e) => setTargetBand(e.target.value)}
                placeholder="VD: 6.5 hoặc 7.0"
                className="pill-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#355464] mb-1">
                Lịch học dự kiến
              </label>
              <input
                type="text"
                value={scheduleLabel}
                onChange={(e) => setScheduleLabel(e.target.value)}
                placeholder="VD: Thứ 2 & Thứ 6 · 19:30–21:00"
                className="pill-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            {error && (
              <div className="md:col-span-2 rounded-2xl bg-red-50 border border-red-200 px-4 py-2 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}

            <div className="md:col-span-2 flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-full border border-[#cde6e8] px-4 py-2 text-sm font-bold text-[#527182] hover:bg-[#eef9f9] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creating}
                className="btn-tangerine rounded-full px-6 py-2 text-sm font-extrabold cursor-pointer"
              >
                {creating ? "Đang tạo..." : "Lưu & Tạo lớp"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Class Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2].map((i) => (
            <div key={i} className="card-soft p-6 h-56 animate-pulse bg-white/70" />
          ))}
        </div>
      ) : classes.length === 0 ? (
        <div className="card-soft p-10 text-center space-y-3">
          <p className="text-base font-bold text-[#163242]">
            Chưa có lớp học nào.
          </p>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-tangerine rounded-full px-5 py-2.5 text-sm font-extrabold cursor-pointer"
          >
            Tạo lớp đầu tiên
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {classes.map((cls) => (
            <div
              key={cls.id}
              className="card-soft p-6 flex flex-col justify-between gap-4 hover:border-[#4ec3bd] transition"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-extrabold text-[#163242]">
                        {cls.name}
                      </h2>
                      {cls.target_band && (
                        <span className="rounded-full bg-[#fff3e4] border border-[#ffd8ad] px-2.5 py-0.5 text-xs font-extrabold text-[#c25e00]">
                          Mục tiêu {cls.target_band}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-[#527182] font-medium">
                      {cls.schedule_label && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-[#2ec4b6]" />
                          {cls.schedule_label}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-[#ff9f38]" />
                        {cls.student_count} học sinh
                      </span>
                      <span className="rounded-md bg-[#eef9f9] px-2 py-0.5 font-mono text-[11px] font-bold text-[#163242]">
                        Mã mời: {cls.invite_code}
                      </span>
                    </div>
                  </div>
                </div>

                {cls.curriculum_name && (
                  <div className="rounded-2xl bg-[#f3fbfb] border border-[#d6eeee] px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#355464] truncate">
                      Curriculum: <strong className="text-[#163242]">{cls.curriculum_name}</strong>
                    </span>
                    <span className="shrink-0 font-bold text-[#0f766e]">
                      {cls.taught_lessons}/{cls.total_lessons} buổi đã dạy
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-2xl border border-[#e3f2f2] p-3 bg-white">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#5c7b8c]">
                      Buổi vừa dạy
                    </p>
                    {cls.lastTaught ? (
                      <div className="mt-1 space-y-1">
                        <p className="font-bold text-[#163242] line-clamp-1">
                          {cls.lastTaught.title}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <LessonStatusBadge status={cls.lastTaught.status} />
                          {cls.lastTaught.taught_date && (
                            <span className="text-[11px] text-[#5c7b8c]">
                              {cls.lastTaught.taught_date}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1 text-[#6b8796]">Chưa ghi nhận buổi nào</p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[#e3f2f2] p-3 bg-white">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#5c7b8c]">
                      Buổi tiếp theo
                    </p>
                    {cls.nextLesson ? (
                      <p className="mt-1 font-bold text-[#163242] line-clamp-2">
                        {cls.nextLesson.title}
                      </p>
                    ) : (
                      <p className="mt-1 text-emerald-700 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Đã hoàn thành lộ trình
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#e5f3f3]">
                <div className="flex items-center gap-2">
                  {cls.review_count > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-bold text-amber-800">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {cls.review_count} nội dung cần ôn
                    </span>
                  )}
                  {cls.pending_action_count > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 border border-orange-200 px-2.5 py-1 text-xs font-bold text-orange-700">
                      {cls.pending_action_count} bài cần xử lý
                    </span>
                  )}
                </div>

                <Link
                  href={`/teacher/classes/${cls.id}`}
                  className="btn-mint inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
                >
                  Mở lớp học
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
