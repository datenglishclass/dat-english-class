import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { StudentMessagesView } from "@/components/MessagesView";

export const dynamic = "force-dynamic";

export default async function StudentMessagesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <Suspense>
      <StudentMessagesView meId={user.id} />
    </Suspense>
  );
}
