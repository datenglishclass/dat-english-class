import { VocabSetEditor } from "@/components/vocab/VocabSetEditor";

export default async function TeacherEditSetPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ class?: string }>;
}) {
  const { id } = await params;
  const { class: classId } = await searchParams;
  return <VocabSetEditor role="teacher" setId={id} classId={classId ?? null} />;
}
