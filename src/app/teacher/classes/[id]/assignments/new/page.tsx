import { AssignmentComposerView, type ComposerSkill } from "@/components/AssignmentComposerView";

const SKILLS: ComposerSkill[] = ["writing", "speaking", "reading", "listening"];

export default async function NewAssignmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lessonId?: string; studentId?: string; skill?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const skill = SKILLS.find((s) => s === sp.skill);
  return (
    <AssignmentComposerView
      classId={id}
      initialLessonId={sp.lessonId || ""}
      initialStudentId={sp.studentId || ""}
      initialSkill={skill}
    />
  );
}
