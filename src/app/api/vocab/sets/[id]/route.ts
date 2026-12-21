import { deleteSet, getSetDetail, updateSet } from "@/lib/vocab/server";
import { readJson, vocabRoute } from "@/lib/vocab/route-helpers";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, context: Ctx) {
  const { id } = await context.params;
  const classId = new URL(req.url).searchParams.get("class");
  return vocabRoute((user) => getSetDetail(user, id, classId));
}

export async function PATCH(req: Request, context: Ctx) {
  const { id } = await context.params;
  return vocabRoute(async (user) => updateSet(user, id, await readJson(req)));
}

export async function DELETE(_req: Request, context: Ctx) {
  const { id } = await context.params;
  return vocabRoute((user) => deleteSet(user, id));
}
