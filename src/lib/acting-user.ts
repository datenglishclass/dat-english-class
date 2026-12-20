import { AsyncLocalStorage } from "node:async_hooks";
import type { SessionUser } from "./types";

/**
 * Lets server code that already proved who the teacher is (the Claude connector,
 * /api/mcp) reuse the normal route handlers, which ask getCurrentUser().
 * Nothing in a request can set this: only runAsUser() does.
 */
const store = new AsyncLocalStorage<SessionUser>();

export function runAsUser<T>(user: SessionUser, fn: () => Promise<T>): Promise<T> {
  return store.run(user, fn);
}

export function actingUser(): SessionUser | null {
  return store.getStore() ?? null;
}
