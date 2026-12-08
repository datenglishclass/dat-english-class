import { ClassDetailView } from "@/components/ClassDetailView";

export default async function ClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ClassDetailView classId={id} />;
}
