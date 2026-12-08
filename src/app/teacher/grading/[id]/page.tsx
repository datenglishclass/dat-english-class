import { GradingStudioView } from "@/components/GradingStudioView";

export default async function GradingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <GradingStudioView studentAssignmentId={id} />;
}
