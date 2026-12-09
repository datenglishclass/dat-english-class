"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { forgetPushOnThisDevice } from "@/lib/push-client";

/** Full-width logout for the account page (the header hides its icon on phones). */
export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await forgetPushOnThisDevice();
        await fetch("/api/auth/logout", { method: "POST" });
        router.push("/");
        router.refresh();
      }}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#dce8f8] bg-white px-5 text-sm font-bold text-[#4b6584] hover:border-[#10243f] hover:text-[#10243f] transition cursor-pointer"
    >
      <LogOut className="h-4 w-4" />
      {busy ? "Đang đăng xuất…" : "Đăng xuất"}
    </button>
  );
}
