/**
 * Demo mode (one-click demo logins, fake students, shared password demo1234)
 * is ON only when NEXT_PUBLIC_DEMO_MODE=1. It is inlined at build time, so the
 * same flag works in server routes and client components.
 * Without the variable, dev (`npm run dev`) keeps the demo and a production
 * build (`npm run build`) is the real classroom.
 */
export function isDemoMode(): boolean {
  const v = process.env.NEXT_PUBLIC_DEMO_MODE;
  if (v === "1") return true;
  if (v === "0") return false;
  return process.env.NODE_ENV !== "production";
}
