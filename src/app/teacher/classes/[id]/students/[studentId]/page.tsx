import { StudentProfileView } from "@/components/StudentProfileView";

export default async function StudentProfilePage({
  params,
}: {
  params: Promise<{ id: string; studentId: string }>;
}) {
  const { id, studentId } = await params;
  return <StudentProfileView classId={id} studentId={studentId} />;
}
