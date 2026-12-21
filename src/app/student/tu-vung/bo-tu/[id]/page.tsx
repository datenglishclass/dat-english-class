import { getCurrentUser } from "@/lib/auth";
import { VocabSetView } from "@/components/vocab/VocabSetView";

export default async function StudentSetPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ class?: string }>;
}) {
  const { id } = await params;
  const { class: classId } = await searchParams;
  const user = await getCurrentUser();
  return <VocabSetView setId={id} classId={classId ?? null} meId={user?.id ?? ""} />;
}
