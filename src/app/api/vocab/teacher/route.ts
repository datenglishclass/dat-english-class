import { allClasses, teacherOverview } from "@/lib/vocab/server";
import { vocabRoute } from "@/lib/vocab/route-helpers";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const classId = params.get("class");
  const onlyClasses = params.get("only") === "classes";
  return vocabRoute(
    async () => {
      const classes = await allClasses();
      if (onlyClasses) return { classes, overview: null };
      const pick = classes.find((c) => c.id === classId)?.id ?? classes[0]?.id ?? null;
      return { classes, overview: pick ? await teacherOverview(pick) : null };
    },
    { role: "teacher" }
  );
}
