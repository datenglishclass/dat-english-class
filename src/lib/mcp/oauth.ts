import crypto from "node:crypto";
import { execute, queryAll, queryOne } from "@/lib/db";
import { getSessionSecret } from "@/lib/auth";
import type { SessionUser, UserRole } from "@/lib/types";

/**
 * A small OAuth 2.1 server (PKCE, public clients) whose only purpose is to let a
 * teacher connect Claude to /api/mcp. Claude never sees the teacher's password:
 * the teacher approves on our own page and can disconnect on the account page.
 *
 * Codes and refresh tokens are stored as hashes. Access tokens are short-lived and
 * signed, and every use still looks up the grant, so disconnecting works at once.
 */

export const MCP_PATH = "/api/mcp";
export const SCOPE = "class";
const CODE_TTL_MS = 5 * 60 * 1000;
export const ACCESS_TTL_SECONDS = 60 * 60;
const REFRESH_TTL_MS = 60 * 24 * 3600 * 1000;
/** A refresh whose answer got lost may be repeated for this long. */
const REFRESH_GRACE_MS = 2 * 60 * 1000;

const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");
const randomToken = () => crypto.randomBytes(32).toString("base64url");

/** Public address of this site as the caller sees it (behind Vercel's proxy too). */
export function publicOrigin(headers: Headers): string {
  const host = (headers.get("x-forwarded-host") || headers.get("host") || "localhost").split(",")[0].trim();
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const proto = (headers.get("x-forwarded-proto") || (local ? "http" : "https")).split(",")[0].trim();
  return `${proto}://${host}`;
}

// ---------- clients ----------

export type ClientKind = { id: "claude-apps" | "claude-code"; name: string };

const HOSTED_CALLBACKS = [
  "https://claude.ai/api/mcp/auth_callback",
  "https://claude.com/api/mcp/auth_callback",
];

/**
 * Who may receive a login code: the Claude apps, or a program on the teacher's own
 * computer (Claude Code). Anything else is refused, so nobody can register a site
 * of their own and trick a teacher into approving it.
 */
export function clientForRedirect(uri: string): ClientKind | null {
  if (HOSTED_CALLBACKS.includes(uri)) return { id: "claude-apps", name: "Claude" };
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return null;
  }
  const loopback =
    url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
    url.pathname === "/callback" &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash;
  return loopback ? { id: "claude-code", name: "Claude trên máy tính" } : null;
}

// ---------- authorize ----------

export type AuthorizeRequest = {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  client: ClientKind;
};

/** Checks the query of /oauth/authorize; a string is an error to show (never a redirect). */
export function parseAuthorize(
  q: Record<string, string | undefined>,
  origin: string
): AuthorizeRequest | string {
  const redirectUri = q.redirect_uri ?? "";
  const client = clientForRedirect(redirectUri);
  if (!client) return "Địa chỉ quay về không phải của Claude, nên trang này không cho kết nối.";
  if (q.client_id !== client.id) return "Yêu cầu kết nối không hợp lệ (client_id).";
  if (q.response_type !== "code") return "Yêu cầu kết nối không hợp lệ (response_type).";
  if (q.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(q.code_challenge ?? "")) {
    return "Yêu cầu kết nối thiếu mã bảo vệ PKCE.";
  }
  if (q.resource && !sameResource(q.resource, origin)) {
    return "Yêu cầu kết nối dành cho một địa chỉ khác.";
  }
  return {
    clientId: client.id,
    redirectUri,
    state: (q.state ?? "").slice(0, 4000),
    codeChallenge: q.code_challenge!,
    client,
  };
}

function sameResource(resource: string, origin: string): boolean {
  return resource.replace(/\/$/, "") === `${origin}${MCP_PATH}`;
}

export async function issueCode(userId: string, r: AuthorizeRequest): Promise<string> {
  const now = Date.now();
  await execute("DELETE FROM oauth_codes WHERE expires_at < ?", [new Date(now).toISOString()]);
  const code = randomToken();
  await execute(
    `INSERT INTO oauth_codes (code_hash, user_id, client_id, redirect_uri, code_challenge, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [sha256(code), userId, r.clientId, r.redirectUri, r.codeChallenge, new Date(now + CODE_TTL_MS).toISOString()]
  );
  return code;
}

// ---------- tokens ----------

export type TokenResponse = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
};

export class OAuthError extends Error {
  constructor(
    public code: "invalid_request" | "invalid_grant" | "invalid_client" | "unsupported_grant_type",
    message: string
  ) {
    super(message);
  }
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", getSessionSecret()).update(`mcp-access:${payload}`).digest("base64url");
}

function makeAccessToken(grantId: string): string {
  const payload = `${grantId}.${Math.floor(Date.now() / 1000) + ACCESS_TTL_SECONDS}`;
  return `${payload}.${sign(payload)}`;
}

function tokenResponse(grantId: string, refresh: string): TokenResponse {
  return {
    access_token: makeAccessToken(grantId),
    token_type: "Bearer",
    expires_in: ACCESS_TTL_SECONDS,
    refresh_token: refresh,
    scope: SCOPE,
  };
}

export async function exchangeCode(p: {
  code: string;
  clientId: string;
  redirectUri: string;
  verifier: string;
}): Promise<TokenResponse> {
  const hash = sha256(p.code);
  const row = await queryOne<{
    user_id: string;
    client_id: string;
    redirect_uri: string;
    code_challenge: string;
    expires_at: string;
  }>("SELECT * FROM oauth_codes WHERE code_hash = ?", [hash]);
  // One use only, whoever wins the delete.
  const taken = await execute("DELETE FROM oauth_codes WHERE code_hash = ?", [hash]);
  if (!row || taken.changes !== 1 || Date.parse(row.expires_at) < Date.now()) {
    throw new OAuthError("invalid_grant", "code expired or already used");
  }
  const challenge = crypto.createHash("sha256").update(p.verifier).digest("base64url");
  if (row.client_id !== p.clientId || row.redirect_uri !== p.redirectUri || row.code_challenge !== challenge) {
    throw new OAuthError("invalid_grant", "code does not match this client");
  }
  if (!(await activeTeacher(row.user_id))) throw new OAuthError("invalid_grant", "account not available");

  const id = `mcp-${crypto.randomUUID()}`;
  const refresh = randomToken();
  const now = new Date();
  await execute(
    `INSERT INTO mcp_grants (id, user_id, client_id, refresh_hash, prev_refresh_hash, refreshed_at, expires_at, created_at, last_used_at)
     VALUES (?, ?, ?, ?, '', ?, ?, ?, ?)`,
    [
      id,
      row.user_id,
      row.client_id,
      sha256(refresh),
      now.toISOString(),
      new Date(now.getTime() + REFRESH_TTL_MS).toISOString(),
      now.toISOString(),
      now.toISOString(),
    ]
  );
  return tokenResponse(id, refresh);
}

export async function refreshGrant(token: string, clientId: string): Promise<TokenResponse> {
  const hash = sha256(token);
  const row = await queryOne<{
    id: string;
    user_id: string;
    client_id: string;
    refresh_hash: string;
    refreshed_at: string;
    expires_at: string;
  }>("SELECT * FROM mcp_grants WHERE refresh_hash = ? OR prev_refresh_hash = ?", [hash, hash]);
  if (!row || row.client_id !== clientId) throw new OAuthError("invalid_grant", "unknown refresh token");
  const now = Date.now();
  const replayed = row.refresh_hash !== hash;
  if (Date.parse(row.expires_at) < now || (replayed && now - Date.parse(row.refreshed_at) > REFRESH_GRACE_MS)) {
    // Expired, or an old token turned up again: it may have leaked, so end the connection.
    await execute("DELETE FROM mcp_grants WHERE id = ?", [row.id]);
    throw new OAuthError("invalid_grant", "refresh token no longer valid");
  }
  if (!(await activeTeacher(row.user_id))) throw new OAuthError("invalid_grant", "account not available");

  const next = randomToken();
  if (replayed) {
    // Repeated call inside the grace window: the window is not extended.
    await execute("UPDATE mcp_grants SET refresh_hash = ? WHERE id = ?", [sha256(next), row.id]);
  } else {
    await execute(
      `UPDATE mcp_grants SET refresh_hash = ?, prev_refresh_hash = ?, refreshed_at = ?, expires_at = ? WHERE id = ?`,
      [sha256(next), hash, new Date(now).toISOString(), new Date(now + REFRESH_TTL_MS).toISOString(), row.id]
    );
  }
  return tokenResponse(row.id, next);
}

async function activeTeacher(userId: string): Promise<boolean> {
  return Boolean(
    await queryOne("SELECT id FROM users WHERE id = ? AND role = 'teacher' AND disabled = 0", [userId])
  );
}

/** The teacher behind `Authorization: Bearer …`, or null (expired, disconnected, locked account). */
export async function userFromBearer(headers: Headers): Promise<SessionUser | null> {
  const m = /^Bearer\s+(\S+)$/i.exec(headers.get("authorization") ?? "");
  const parts = m?.[1].split(".") ?? [];
  if (parts.length !== 3) return null;
  const [grantId, exp, sig] = parts;
  const expected = Buffer.from(sign(`${grantId}.${exp}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  if (!(Number(exp) > Date.now() / 1000)) return null;

  const row = await queryOne<{
    id: string;
    email: string;
    name: string;
    role: UserRole;
    avatar_color: string;
    last_used_at: string;
  }>(
    `SELECT u.id, u.email, u.name, u.role, u.avatar_color, g.last_used_at
     FROM mcp_grants g JOIN users u ON u.id = g.user_id
     WHERE g.id = ? AND u.role = 'teacher' AND u.disabled = 0`,
    [grantId]
  );
  if (!row) return null;
  if (Date.now() - Date.parse(row.last_used_at) > 60_000) {
    await execute("UPDATE mcp_grants SET last_used_at = ? WHERE id = ?", [new Date().toISOString(), grantId]);
  }
  return { id: row.id, email: row.email, name: row.name, role: row.role, avatarColor: row.avatar_color };
}

// ---------- account page ----------

export type Connection = { id: string; name: string; createdAt: string; lastUsedAt: string };

export async function listConnections(userId: string): Promise<Connection[]> {
  const rows = await queryAll<{ id: string; client_id: string; created_at: string; last_used_at: string }>(
    `SELECT id, client_id, created_at, last_used_at FROM mcp_grants
     WHERE user_id = ? AND expires_at > ? ORDER BY last_used_at DESC`,
    [userId, new Date().toISOString()]
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.client_id === "claude-code" ? "Claude trên máy tính" : "Claude (web, điện thoại, máy tính)",
    createdAt: r.created_at,
    lastUsedAt: r.last_used_at,
  }));
}

export async function removeConnection(userId: string, id: string): Promise<boolean> {
  return (await execute("DELETE FROM mcp_grants WHERE id = ? AND user_id = ?", [id, userId])).changes > 0;
}

/** Password changed or account locked: Claude has to be connected again. */
export async function removeAllConnections(userId: string): Promise<void> {
  await execute("DELETE FROM oauth_codes WHERE user_id = ?", [userId]);
  await execute("DELETE FROM mcp_grants WHERE user_id = ?", [userId]);
}
