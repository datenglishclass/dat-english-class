import { TeacherClassesView } from "@/components/TeacherClassesView";
import { PushPromptBanner } from "@/components/PushControls";
import { TodaySummary } from "@/components/TeacherTodayView";

export default function TeacherClassesPage() {
  return (
    <div className="space-y-4">
      <PushPromptBanner />
      <TodaySummary />
      <TeacherClassesView />
    </div>
  );
}
