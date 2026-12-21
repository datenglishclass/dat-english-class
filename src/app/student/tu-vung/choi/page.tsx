import { VocabPlay } from "@/components/vocab/VocabPlay";
import { GAME_IDS, type VocabGameId } from "@/lib/vocab/shared";

export default async function StudentVocabPlayPage({
  searchParams,
}: {
  searchParams: Promise<{ set?: string; game?: string; class?: string }>;
}) {
  const sp = await searchParams;
  const game = (GAME_IDS.has(sp.game ?? "") ? sp.game : "mcq") as VocabGameId;
  const q = sp.class ? `?class=${encodeURIComponent(sp.class)}` : "";
  return (
    <VocabPlay
      key={`${sp.set}-${game}`}
      setId={sp.set ?? null}
      game={game}
      classId={sp.class ?? null}
      backHref={`/student/tu-vung${q}`}
      setHrefBase={sp.set ? `/student/tu-vung/bo-tu/${sp.set}${q}` : `/student/tu-vung${q}`}
    />
  );
}
