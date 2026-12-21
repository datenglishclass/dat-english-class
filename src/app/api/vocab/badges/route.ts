import { studentBadges } from "@/lib/vocab/server";
import { vocabRoute } from "@/lib/vocab/route-helpers";

export async function GET() {
  return vocabRoute((user) => studentBadges(user), { role: "student" });
}
