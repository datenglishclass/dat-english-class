import { TeacherClassesView } from "@/components/TeacherClassesView";
import { PushPromptBanner } from "@/components/PushControls";

export default function TeacherClassesPage() {
  return (
    <div className="space-y-4">
      <PushPromptBanner />
      <TeacherClassesView />
    </div>
  );
}
