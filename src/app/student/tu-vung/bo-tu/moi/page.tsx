import { VocabSetEditor } from "@/components/vocab/VocabSetEditor";

export default async function StudentNewSetPage({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const { class: classId } = await searchParams;
  return <VocabSetEditor role="student" classId={classId ?? null} />;
}
