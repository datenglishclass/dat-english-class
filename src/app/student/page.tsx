import { StudentHomeView } from "@/components/StudentHomeView";
import { PushPromptBanner } from "@/components/PushControls";

export default function StudentHomePage() {
  return (
    <div className="space-y-4">
      <PushPromptBanner />
      <StudentHomeView />
    </div>
  );
}
