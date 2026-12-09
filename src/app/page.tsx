import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { getHomeNotifications } from "@/lib/home-notifications";
import { LandingHomeView } from "@/components/LandingHomeView";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const notifications = await getHomeNotifications(user);
  return <LandingHomeView user={user} notifications={notifications} />;
}
