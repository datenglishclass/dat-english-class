import { ensureSeeded } from "./seed";

let booted = false;

export function ensureBootstrapped(): void {
  if (booted) return;
  ensureSeeded();
  booted = true;
}
