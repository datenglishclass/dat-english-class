import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Lora } from "next/font/google";
import "./globals.css";
import { NOEL_SCRIPT } from "@/lib/noel-script";
import { ConfirmHost } from "@/components/ConfirmDialog";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-vietnam",
});

const lora = Lora({
  subsets: ["latin", "vietnamese"],
  style: ["normal", "italic"],
  variable: "--font-editorial",
});

export const metadata: Metadata = {
  title: "DAT'S ENGLISH CLASS · Học IELTS nhẹ nhàng, tiến bộ mỗi ngày",
  description:
    "Nền tảng dành cho giáo viên và học sinh IELTS: theo dõi lớp học, giáo trình theo tuần, bài tập về nhà và chu trình feedback Speaking & Writing rõ ràng.",
  applicationName: "DAT'S ENGLISH CLASS",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "DAT Class",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={`${beVietnamPro.variable} ${lora.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: NOEL_SCRIPT }} />
      </head>
      <body className="antialiased selection:bg-[#256fe5]/20 selection:text-[#10243f]">
        {children}
        <ConfirmHost />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
