import { VocabSetEditor } from "@/components/vocab/VocabSetEditor";

export default async function TeacherNewSetPage({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const { class: classId } = await searchParams;
  return <VocabSetEditor role="teacher" classId={classId ?? null} />;
}
