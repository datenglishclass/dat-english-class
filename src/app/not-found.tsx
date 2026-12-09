import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandMascot } from "@/components/AppShell";

export const metadata = {
  title: "Không tìm thấy trang · DAT'S ENGLISH CLASS",
};

export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-5 py-12">
      <div className="card-soft w-full max-w-md p-7 sm:p-9 text-center space-y-5">
        <Link
          href="/"
          className="mx-auto flex w-fit items-center gap-2.5 rounded-2xl px-2 py-1 transition hover:bg-[#f4f8fc]"
        >
          <BrandMascot size={34} />
          <span className="text-sm font-extrabold tracking-tight text-[#10243f]">
            DAT&apos;S ENGLISH CLASS
          </span>
        </Link>

        <div className="space-y-2">
          <p className="text-5xl font-extrabold tracking-tight text-[#256fe5]/25" aria-hidden="true">
            404
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#10243f]">
            Không tìm thấy trang này
          </h1>
          <p className="text-sm leading-relaxed text-[#527182]">
            Đường dẫn có thể bị gõ sai, hoặc bài tập, lớp học này đã bị xóa. Bạn thử quay về trang
            chủ rồi vào lại từ menu nhé.
          </p>
        </div>

        <Link
          href="/"
          className="btn-tangerine inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-full px-6 text-sm font-extrabold"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Về trang chủ
        </Link>
      </div>
    </main>
  );
}
