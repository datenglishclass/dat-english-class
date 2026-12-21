import { VocabPlay } from "@/components/vocab/VocabPlay";
import { GAME_IDS, type VocabGameId } from "@/lib/vocab/shared";

export default async function TeacherVocabPlayPage({
  searchParams,
}: {
  searchParams: Promise<{ set?: string; game?: string; class?: string }>;
}) {
  const sp = await searchParams;
  const game = (GAME_IDS.has(sp.game ?? "") && sp.game !== "review" ? sp.game : "race") as VocabGameId;
  const q = sp.class ? `?class=${encodeURIComponent(sp.class)}` : "";
  return (
    <VocabPlay
      key={`${sp.set}-${game}`}
      setId={sp.set ?? null}
      game={game}
      classId={sp.class ?? null}
      preview
      backHref={`/teacher/tu-vung${q}`}
      setHrefBase={`/teacher/tu-vung${q}`}
    />
  );
}
