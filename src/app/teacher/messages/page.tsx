import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { TeacherMessagesView } from "@/components/MessagesView";

export const dynamic = "force-dynamic";

export default async function TeacherMessagesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <Suspense>
      <TeacherMessagesView meId={user.id} />
    </Suspense>
  );
}
