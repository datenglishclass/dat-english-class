import { ensureDbReady } from "../src/lib/db";
import { ensureSeeded } from "../src/lib/seed";

async function main() {
  await ensureDbReady();
  await ensureSeeded();
  console.log(
    "DAT's English Class: Database and private demo audio files seeded successfully."
  );
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
