import { recordPlay } from "@/lib/vocab/server";
import { readJson, vocabRoute } from "@/lib/vocab/route-helpers";

export async function POST(req: Request) {
  return vocabRoute(async (user) => recordPlay(user, await readJson(req)), { role: "student" });
}
