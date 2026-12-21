import { setHidden } from "@/lib/vocab/server";
import { readJson, vocabRoute } from "@/lib/vocab/route-helpers";

export async function POST(req: Request) {
  return vocabRoute(
    async () => {
      const body = await readJson(req);
      return setHidden(String(body.studentId ?? ""), body.hidden === true);
    },
    { role: "teacher" }
  );
}
