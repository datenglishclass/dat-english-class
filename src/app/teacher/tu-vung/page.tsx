import { TeacherVocabView } from "@/components/vocab/TeacherVocabView";

export default async function TeacherVocabPage({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const { class: classId } = await searchParams;
  return <TeacherVocabView initialClass={classId ?? null} />;
}
