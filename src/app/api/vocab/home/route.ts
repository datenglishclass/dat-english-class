import { studentHome } from "@/lib/vocab/server";
import { vocabRoute } from "@/lib/vocab/route-helpers";

export async function GET(req: Request) {
  const classId = new URL(req.url).searchParams.get("class");
  return vocabRoute((user) => studentHome(user, classId), { role: "student" });
}
