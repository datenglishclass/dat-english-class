import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  isR2Mode,
  r2Delete,
  r2DownloadUrl,
  r2Get,
  r2Put,
  r2Size,
  r2UploadUrl,
} from "./r2";

export { isR2Mode };

const BUCKET_NAME = process.env.SUPABASE_STORAGE_BUCKET || "private-files";

let supabaseAdmin: SupabaseClient | null = null;
let bucketReadyPromise: Promise<void> | null = null;

export function storageModeLabel(): string {
  if (isR2Mode()) return "cloudflare-r2";
  return isSupabaseStorageMode() ? "supabase-storage" : "local-disk";
}

/** Supabase Storage is used only when R2 is not configured. */
export function isSupabaseStorageMode(): boolean {
  if (isR2Mode()) return false;
  return Boolean(
    process.env.SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

function getSupabaseAdmin(): SupabaseClient {
  if (supabaseAdmin) return supabaseAdmin;
  // Accept "https://ref.supabase.co/", ".../rest/v1/" etc.: keep only the origin,
  // otherwise Storage calls fail with "Invalid path specified in request URL".
  const rawUrl = process.env.SUPABASE_URL!.trim();
  let baseUrl = rawUrl.replace(/\/+$/, "");
  try {
    baseUrl = new URL(rawUrl).origin;
  } catch {
    /* keep trimmed value */
  }
  supabaseAdmin = createClient(
    baseUrl,
    process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );
  return supabaseAdmin;
}

async function ensureSupabaseBucket(): Promise<void> {
  if (bucketReadyPromise) return bucketReadyPromise;
  bucketReadyPromise = (async () => {
    const client = getSupabaseAdmin();
    const { data } = await client.storage.getBucket(BUCKET_NAME);
    if (!data) {
      await client.storage.createBucket(BUCKET_NAME, {
        public: false,
        fileSizeLimit: 26 * 1024 * 1024, // 26MB
      });
    }
  })().catch(() => {
    bucketReadyPromise = null;
  });
  return bucketReadyPromise;
}

export function getPrivateStorageDir(): string {
  const configured = process.env.PRIVATE_STORAGE_DIR || "./storage/private";
  const resolved = path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
  if (!fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }
  return resolved;
}

export async function savePrivateFile(
  storageKey: string,
  data: Buffer,
  mimeType: string
): Promise<void> {
  if (isR2Mode()) return r2Put(storageKey, data, mimeType);
  if (isSupabaseStorageMode()) {
    await ensureSupabaseBucket();
    const client = getSupabaseAdmin();
    const { error } = await client.storage
      .from(BUCKET_NAME)
      .upload(storageKey, data, {
        contentType: mimeType || "application/octet-stream",
        upsert: true,
      });
    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }
    return;
  }

  const destPath = path.join(getPrivateStorageDir(), storageKey);
  const dir = path.dirname(destPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(destPath, data);
}

export async function readPrivateFile(
  storageKey: string
): Promise<Buffer | null> {
  if (isR2Mode()) return r2Get(storageKey);
  if (isSupabaseStorageMode()) {
    await ensureSupabaseBucket();
    const client = getSupabaseAdmin();
    const { data, error } = await client.storage
      .from(BUCKET_NAME)
      .download(storageKey);
    if (error || !data) return null;
    const ab = await data.arrayBuffer();
    return Buffer.from(ab);
  }

  const filePath = path.join(getPrivateStorageDir(), storageKey);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath);
}

/**
 * Vercel functions accept at most 4.5MB per request and response, so in
 * Supabase mode the browser uploads straight to Storage with a signed URL
 * and downloads through a short-lived signed URL.
 */
export async function createDirectUploadUrl(
  storageKey: string
): Promise<string | null> {
  if (isR2Mode()) return r2UploadUrl(storageKey);
  if (!isSupabaseStorageMode()) return null;
  await ensureSupabaseBucket();
  const { data, error } = await getSupabaseAdmin()
    .storage.from(BUCKET_NAME)
    .createSignedUploadUrl(storageKey);
  if (error || !data) {
    throw new Error(`Không tạo được link tải lên: ${error?.message ?? "?"}`);
  }
  return data.signedUrl;
}

export async function getStoredFileSize(
  storageKey: string
): Promise<number | null> {
  if (isR2Mode()) return r2Size(storageKey);
  if (isSupabaseStorageMode()) {
    const { data, error } = await getSupabaseAdmin()
      .storage.from(BUCKET_NAME)
      .info(storageKey);
    if (error || !data) return null;
    return Number(data.size ?? 0);
  }
  const filePath = path.join(getPrivateStorageDir(), storageKey);
  return fs.existsSync(filePath) ? fs.statSync(filePath).size : null;
}

export async function deletePrivateFile(storageKey: string): Promise<void> {
  if (isR2Mode()) return r2Delete(storageKey);
  if (isSupabaseStorageMode()) {
    await getSupabaseAdmin().storage.from(BUCKET_NAME).remove([storageKey]);
    return;
  }
  const filePath = path.join(getPrivateStorageDir(), storageKey);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

export async function createSignedDownloadUrl(
  storageKey: string,
  downloadName?: string
): Promise<string | null> {
  if (isR2Mode()) return r2DownloadUrl(storageKey, downloadName);
  if (!isSupabaseStorageMode()) return null;
  const { data, error } = await getSupabaseAdmin()
    .storage.from(BUCKET_NAME)
    .createSignedUrl(storageKey, 60 * 60, downloadName ? { download: downloadName } : undefined);
  if (error || !data) return null;
  return data.signedUrl;
}

/** Best-effort removal of many stored files (used when deleting classes/students). */
export async function deletePrivateFiles(storageKeys: string[]): Promise<void> {
  if (isR2Mode()) {
    for (const key of storageKeys) await r2Delete(key).catch(() => {});
    return;
  }
  if (!storageKeys.length) return;
  if (isSupabaseStorageMode()) {
    for (let i = 0; i < storageKeys.length; i += 100) {
      await getSupabaseAdmin()
        .storage.from(BUCKET_NAME)
        .remove(storageKeys.slice(i, i + 100));
    }
    return;
  }
  for (const key of storageKeys) {
    const filePath = path.join(getPrivateStorageDir(), key);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
}
