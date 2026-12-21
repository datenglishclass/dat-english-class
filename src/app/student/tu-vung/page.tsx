import { VocabHome } from "@/components/vocab/VocabHome";

export default async function StudentVocabPage({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const { class: classId } = await searchParams;
  return <VocabHome initialClass={classId ?? null} />;
}
