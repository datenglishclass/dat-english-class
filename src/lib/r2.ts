import { AwsClient } from "aws4fetch";

/**
 * Cloudflare R2 (S3-compatible) private file storage. Used when all four
 * R2_* variables are set; otherwise storage.ts falls back to Supabase/local.
 */
export function isR2Mode(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET?.trim()
  );
}

let client: AwsClient | null = null;
function r2(): AwsClient {
  if (!client) {
    client = new AwsClient({
      accessKeyId: process.env.R2_ACCESS_KEY_ID!.trim(),
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!.trim(),
      service: "s3",
      region: "auto",
    });
  }
  return client;
}

function objectUrl(key: string): URL {
  const account = process.env.R2_ACCOUNT_ID!.trim();
  const bucket = process.env.R2_BUCKET!.trim();
  const path = key.split("/").map(encodeURIComponent).join("/");
  return new URL(`https://${account}.r2.cloudflarestorage.com/${bucket}/${path}`);
}

async function presign(
  method: "GET" | "PUT",
  key: string,
  expiresSeconds: number,
  query: Record<string, string> = {}
): Promise<string> {
  const url = objectUrl(key);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  url.searchParams.set("X-Amz-Expires", String(expiresSeconds));
  const signed = await r2().sign(url.toString(), {
    method,
    aws: { signQuery: true },
  });
  return signed.url;
}

/** Browser PUTs the file here (valid 15 minutes). */
export function r2UploadUrl(key: string): Promise<string> {
  return presign("PUT", key, 15 * 60);
}

/** Short-lived (1 hour) download link; Range requests work on it. */
export function r2DownloadUrl(key: string, downloadName?: string): Promise<string> {
  const query: Record<string, string> = {};
  if (downloadName) {
    query["response-content-disposition"] =
      `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`;
  }
  return presign("GET", key, 60 * 60, query);
}

export async function r2Put(key: string, data: Buffer, mimeType: string): Promise<void> {
  const res = await r2().fetch(objectUrl(key).toString(), {
    method: "PUT",
    headers: { "Content-Type": mimeType || "application/octet-stream" },
    body: new Uint8Array(data),
  });
  if (!res.ok) throw new Error(`R2 upload failed: ${res.status} ${await res.text()}`);
}

export async function r2Get(key: string): Promise<Buffer | null> {
  const res = await r2().fetch(objectUrl(key).toString());
  if (!res.ok) return null;
  return Buffer.from(await res.arrayBuffer());
}

export async function r2Size(key: string): Promise<number | null> {
  const res = await r2().fetch(objectUrl(key).toString(), { method: "HEAD" });
  if (!res.ok) return null;
  return Number(res.headers.get("content-length") ?? 0);
}

export async function r2Delete(key: string): Promise<void> {
  await r2().fetch(objectUrl(key).toString(), { method: "DELETE" });
}

/** Keys under a prefix (up to 1000), oldest name first. */
export async function r2List(prefix: string): Promise<string[]> {
  const account = process.env.R2_ACCOUNT_ID!.trim();
  const bucket = process.env.R2_BUCKET!.trim();
  const url = new URL(`https://${account}.r2.cloudflarestorage.com/${bucket}`);
  url.searchParams.set("list-type", "2");
  url.searchParams.set("prefix", prefix);
  const res = await r2().fetch(url.toString());
  if (!res.ok) return [];
  const xml = await res.text();
  return [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]).sort();
}
