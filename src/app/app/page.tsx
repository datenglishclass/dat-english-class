import { redirect } from "next/navigation";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Where the installed app opens: straight to the right home, or to login. */
export default async function AppStartPage() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  redirect(user.role === "teacher" ? "/teacher/classes" : "/student");
}
