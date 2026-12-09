"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Bell,
  Check,
  Copy,
  Download,
  EllipsisVertical,
  Share,
  SquarePlus,
} from "lucide-react";
import { BrandMascot } from "@/components/AppShell";
import { isIos, isStandalone } from "@/lib/push-client";

type Platform = "iphone" | "android";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex gap-3.5">
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#10243f] text-sm font-extrabold text-white"
      >
        {n}
      </span>
      <div className="min-w-0 pt-1">
        <p className="text-[15px] font-bold text-[#10243f]">{title}</p>
        {children && <div className="mt-1 text-sm leading-relaxed text-[#355464]">{children}</div>}
      </div>
    </li>
  );
}

function Key({ children }: { children: React.ReactNode }) {
  return (
    <span className="mx-0.5 inline-flex items-center gap-1 rounded-md border border-[#cfe0f4] bg-[#f3f8ff] px-1.5 py-0.5 align-middle text-[13px] font-bold text-[#10243f]">
      {children}
    </span>
  );
}

export function InstallGuide({ loggedIn }: { loggedIn: boolean }) {
  const [platform, setPlatform] = useState<Platform>("android");
  const [installed, setInstalled] = useState(false);
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPlatform(isIos() ? "iphone" : "android");
    setInstalled(isStandalone());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function installNow() {
    if (!prompt) return;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === "accepted") setInstalled(true);
    setPrompt(null);
  }

  async function copyLink() {
    const url = `${window.location.origin}/cai-app`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Sao chép đường dẫn này:", url);
    }
  }

  const afterInstall = (
    <>
      <Step n={platform === "iphone" ? 4 : 3} title="Mở app từ biểu tượng mới và đăng nhập">
        Biểu tượng <strong>DAT Class</strong> nằm trên màn hình chính như mọi app khác.
      </Step>
      <Step n={platform === "iphone" ? 5 : 4} title="Bấm “Bật thông báo” rồi chọn Cho phép">
        Nút này ở trang chủ của app và trong mục <strong>Tài khoản</strong>. Mỗi máy cần bật một lần.
      </Step>
    </>
  );

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={loggedIn ? "/app" : "/"}
          className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-sm font-bold text-[#4b6584] hover:text-[#10243f]"
        >
          <ArrowLeft className="h-4 w-4" />
          {loggedIn ? "Về lớp học" : "Trang chủ"}
        </Link>
        <button
          type="button"
          onClick={copyLink}
          className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#dce8f8] bg-white px-4 text-xs font-bold text-[#10243f] hover:border-[#256fe5] cursor-pointer"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          {copied ? (
            "Đã sao chép"
          ) : (
            <>
              <span className="sm:hidden">Sao chép link</span>
              <span className="hidden sm:inline">Sao chép đường dẫn gửi lớp</span>
            </>
          )}
        </button>
      </div>

      <header className="hero-aqua-gradient rounded-3xl p-5 sm:p-6 text-white shadow-lg flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4">
        <span className="flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-2xl bg-white shadow-md">
          <BrandMascot size={44} />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Cài app lên điện thoại</h1>
          <p className="mt-1 text-sm font-medium text-white/90">
            Mở lớp bằng một chạm và nhận thông báo khi thầy cô nhắn tin, giao bài hoặc trả feedback. Miễn phí, không cần CH Play hay App Store.
          </p>
        </div>
      </header>

      {installed && (
        <div className="card-soft flex items-start gap-3 p-4">
          <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <p className="text-sm text-[#355464]">
            Bạn đang dùng app rồi. Chỉ còn bước bật thông báo ở{" "}
            <Link href="/account" className="font-bold text-[#1d5ec9] underline">
              Tài khoản
            </Link>
            .
          </p>
        </div>
      )}

      <div
        role="tablist"
        aria-label="Chọn loại điện thoại"
        className="grid grid-cols-2 gap-1 rounded-full border border-[#d6e6fb] bg-[#eef5ff] p-1"
      >
        {(
          [
            ["android", "Android"],
            ["iphone", "iPhone / iPad"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={platform === key}
            onClick={() => setPlatform(key)}
            className={`min-h-11 rounded-full text-sm font-bold cursor-pointer transition ${
              platform === key ? "bg-white text-[#10243f] shadow-xs" : "text-[#4b6584]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="card-soft p-5 sm:p-6 space-y-5" role="tabpanel">
        {platform === "android" ? (
          <>
            {prompt && !installed && (
              <button
                type="button"
                onClick={installNow}
                className="btn-tangerine inline-flex min-h-11 items-center gap-2 rounded-full px-6 text-sm font-extrabold cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Cài app ngay
              </button>
            )}
            <ol className="space-y-4">
              <Step n={1} title="Mở trang này bằng Chrome">
                Nếu đang mở trong Zalo hay Messenger, bấm <Key><EllipsisVertical className="h-3.5 w-3.5" /></Key> rồi chọn mở bằng trình duyệt.
              </Step>
              <Step n={2} title="Bấm nút menu rồi chọn Cài đặt ứng dụng">
                Nút <Key><EllipsisVertical className="h-3.5 w-3.5" /> menu</Key> ở góc trên bên phải. Có máy ghi là{" "}
                <strong>Thêm vào màn hình chính</strong>. Bấm <strong>Cài đặt</strong> để xác nhận.
              </Step>
              {afterInstall}
            </ol>
            <p className="rounded-2xl bg-[#f3f8ff] p-3.5 text-[13px] leading-relaxed text-[#355464]">
              Trên Android, không cài app vẫn nhận được thông báo: chỉ cần đăng nhập bằng Chrome và bấm Bật thông báo. Cài app cho tiện mở lại.
            </p>
          </>
        ) : (
          <>
            <ol className="space-y-4">
              <Step n={1} title="Mở trang này bằng Safari">
                Nếu đang mở trong Zalo hay Messenger, chọn <strong>Mở bằng Safari</strong> trước.
              </Step>
              <Step n={2} title="Bấm nút Chia sẻ">
                Nút <Key><Share className="h-3.5 w-3.5" /> Chia sẻ</Key> ở thanh dưới cùng (iPad: góc trên).
              </Step>
              <Step n={3} title="Chọn Thêm vào MH chính, rồi bấm Thêm">
                Kéo danh sách xuống để thấy <Key><SquarePlus className="h-3.5 w-3.5" /> Thêm vào MH chính</Key>.
              </Step>
              {afterInstall}
            </ol>
            <p className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-[13px] leading-relaxed text-amber-900">
              iPhone cần <strong>iOS 16.4 trở lên</strong> (Cài đặt → Cài đặt chung → Giới thiệu) và chỉ nhận thông báo khi mở lớp từ biểu tượng trên màn hình chính, không phải từ tab Safari.
            </p>
          </>
        )}
      </section>

      <section className="card-soft p-5 sm:p-6 space-y-2">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-[#10243f]">
          <Bell className="h-5 w-5 text-[#256fe5]" />
          Bạn sẽ được báo khi
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-[#355464]">
          <li>Thầy cô nhắn riêng cho bạn hoặc gửi thông báo cho cả lớp</li>
          <li>Có bài tập mới</li>
          <li>Bài của bạn đã có feedback, hoặc thầy cô nhờ sửa lại</li>
          <li>Bài sắp hết hạn mà bạn chưa nộp (8 giờ sáng, hôm trước và ngày hết hạn)</li>
        </ul>
        <p className="pt-1 text-[13px] text-[#5c7494]">
          Không thấy thông báo? Kiểm tra chế độ Không làm phiền và mục Thông báo trong Cài đặt của điện thoại.
        </p>
      </section>
    </main>
  );
}
