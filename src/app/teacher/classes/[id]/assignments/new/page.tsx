import { AssignmentComposerView } from "@/components/AssignmentComposerView";

export default async function NewAssignmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lessonId?: string; studentId?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  return (
    <AssignmentComposerView
      classId={id}
      initialLessonId={sp.lessonId || ""}
      initialStudentId={sp.studentId || ""}
    />
  );
}
