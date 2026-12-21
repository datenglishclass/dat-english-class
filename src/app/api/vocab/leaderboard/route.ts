import { leaderboard, type LeaderRange } from "@/lib/vocab/server";
import { vocabRoute } from "@/lib/vocab/route-helpers";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const raw = params.get("range");
  const range: LeaderRange = raw === "month" || raw === "all" ? raw : "week";
  return vocabRoute((user) => leaderboard(user, params.get("class"), range));
}
