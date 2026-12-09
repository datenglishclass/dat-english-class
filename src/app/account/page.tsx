import { redirect } from "next/navigation";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser, isMainTeacher } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";
import { TeacherTeamPanel } from "@/components/TeacherTeamPanel";
import { BackupPanel } from "@/components/BackupPanel";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AppShell user={user}>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#10243f]">Tài khoản</h1>
          <p className="text-sm text-[#5c7494]">{user.email}</p>
        </div>
        <ChangePasswordForm />
        {isMainTeacher(user) && <TeacherTeamPanel />}
        {isMainTeacher(user) && <BackupPanel />}
      </div>
    </AppShell>
  );
}
