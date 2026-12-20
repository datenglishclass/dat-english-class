import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { parseAuthorize, publicOrigin } from "@/lib/mcp/oauth";
import { BrandMascot } from "@/components/AppShell";
import { ClaudeConsent } from "@/components/ClaudeConsent";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kết nối Claude · DAT'S ENGLISH CLASS", robots: { index: false } };

/** Where Claude sends the teacher to approve the connection. */
export default async function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureBootstrapped();
  const query: Record<string, string> = {};
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string") query[k] = v;

  const request = parseAuthorize(query, publicOrigin(await headers()));
  const user = await getCurrentUser();
  if (typeof request !== "string" && !user) {
    redirect(`/login?next=${encodeURIComponent(`/oauth/authorize?${new URLSearchParams(query)}`)}`);
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="card-soft w-full max-w-lg p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <BrandMascot size={32} />
          <span className="text-sm font-extrabold text-[#10243f]">DAT&apos;S ENGLISH CLASS</span>
        </div>
        {typeof request === "string" ? (
          <Notice title="Không kết nối được" text={request} />
        ) : user!.role !== "teacher" ? (
          <Notice
            title="Chỉ thầy cô mới kết nối được Claude"
            text="Bạn đang đăng nhập bằng tài khoản học sinh."
          />
        ) : (
          <ClaudeConsent
            query={query}
            clientName={request.client.name}
            returnHost={new URL(request.redirectUri).host}
            onThisComputer={request.client.id === "claude-code"}
            teacherName={user!.name}
            teacherEmail={user!.email}
          />
        )}
      </div>
    </main>
  );
}

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <div className="space-y-2">
      <h1 className="text-xl font-extrabold text-[#163242]">{title}</h1>
      <p className="text-sm text-[#5c7494]">{text}</p>
    </div>
  );
}
