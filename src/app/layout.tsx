import type { Metadata } from "next";
import { Be_Vietnam_Pro, Lora } from "next/font/google";
import "./globals.css";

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
  title: "DAT's English Class · Học IELTS nhẹ nhàng, tiến bộ mỗi ngày",
  description:
    "Nền tảng dành cho giáo viên và học sinh IELTS: theo dõi lớp học, curriculum theo tuần, homework và chu trình feedback Speaking & Writing rõ ràng.",
  icons: {
    icon: "/images/dat-logo.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={`${beVietnamPro.variable} ${lora.variable}`}>
      <body className="antialiased selection:bg-[#256fe5]/20 selection:text-[#10243f]">
        {children}
      </body>
    </html>
  );
}
