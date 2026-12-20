import { redirect } from "next/navigation";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser, isMainTeacher } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";
import { TeacherTeamPanel } from "@/components/TeacherTeamPanel";
import { ClaudeConnectPanel } from "@/components/ClaudeConnectPanel";
import { BackupPanel } from "@/components/BackupPanel";
import { PushSettingsCard } from "@/components/PushControls";
import { LogoutButton } from "@/components/LogoutButton";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const main = isMainTeacher(user);
  const roleLabel =
    user.role === "student" ? "Học sinh" : main ? "Giáo viên chính" : "Giáo viên";

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <div className="hero-aqua-gradient rounded-3xl p-5 sm:p-6 text-white shadow-lg flex items-center gap-4">
          <span
            className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl text-xl sm:text-2xl font-extrabold text-white ring-2 ring-white/70 shadow-md"
            style={{ backgroundColor: user.avatarColor || "#ff9f38" }}
            aria-hidden="true"
          >
            {user.name.trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Tài khoản</h1>
            <p className="mt-1 text-sm font-medium text-white/90 break-words">
              {user.name} · {roleLabel} · {user.email}
            </p>
          </div>
        </div>

        {main ? (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
            <div className="space-y-4">
              <PushSettingsCard />
              <ChangePasswordForm />
            </div>
            <div className="space-y-4">
              <ClaudeConnectPanel />
              <TeacherTeamPanel />
              <BackupPanel />
            </div>
          </div>
        ) : (
          <div className="max-w-md space-y-4">
            <PushSettingsCard />
            {user.role === "teacher" && <ClaudeConnectPanel />}
            <ChangePasswordForm />
          </div>
        )}
        <div className="sm:hidden">
          <LogoutButton />
        </div>
      </div>
    </AppShell>
  );
}
