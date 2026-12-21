import { reviewItems } from "@/lib/vocab/server";
import { vocabRoute } from "@/lib/vocab/route-helpers";

export async function GET() {
  return vocabRoute(async (user) => ({ items: await reviewItems(user.id) }), { role: "student" });
}
