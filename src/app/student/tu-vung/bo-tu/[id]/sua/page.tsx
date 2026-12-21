import { VocabSetEditor } from "@/components/vocab/VocabSetEditor";

export default async function StudentEditSetPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ class?: string }>;
}) {
  const { id } = await params;
  const { class: classId } = await searchParams;
  return <VocabSetEditor role="student" setId={id} classId={classId ?? null} />;
}
