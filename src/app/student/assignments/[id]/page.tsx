import { StudentAssignmentView } from "@/components/StudentAssignmentView";

export default async function StudentAssignmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <StudentAssignmentView studentAssignmentId={id} />;
}
