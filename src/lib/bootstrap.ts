import { ensureDbReady } from "./db";
import { ensureSeeded } from "./seed";

let bootPromise: Promise<void> | null = null;

export async function ensureBootstrapped(): Promise<void> {
  if (bootPromise) return bootPromise;
  bootPromise = (async () => {
    await ensureDbReady();
    await ensureSeeded();
  })().catch((err) => {
    bootPromise = null;
    throw err;
  });
  return bootPromise;
}
