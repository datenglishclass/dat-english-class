import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { getHomeNotifications } from "@/lib/home-notifications";
import { LandingHomeView } from "@/components/LandingHomeView";

export default async function HomePage() {
  ensureBootstrapped();
  const user = await getCurrentUser();
  const notifications = getHomeNotifications(user);
  return <LandingHomeView user={user} notifications={notifications} />;
}
