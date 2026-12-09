import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { InstallGuide } from "@/components/InstallGuide";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Cài app · DAT'S ENGLISH CLASS",
  description: "Cách cài app lớp học lên điện thoại Android và iPhone, và bật thông báo.",
};

export default async function InstallPage() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  return <InstallGuide loggedIn={Boolean(user)} />;
}
