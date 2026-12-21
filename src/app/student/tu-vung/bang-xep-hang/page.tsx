import { VocabLeaderboard } from "@/components/vocab/VocabLeaderboard";

export default async function StudentVocabBoardPage({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const { class: classId } = await searchParams;
  return <VocabLeaderboard classId={classId ?? null} />;
}
