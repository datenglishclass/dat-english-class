import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const BUCKET_NAME = process.env.SUPABASE_STORAGE_BUCKET || "private-files";

let supabaseAdmin: SupabaseClient | null = null;
let bucketReadyPromise: Promise<void> | null = null;

export function isSupabaseStorageMode(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

function getSupabaseAdmin(): SupabaseClient {
  if (supabaseAdmin) return supabaseAdmin;
  supabaseAdmin = createClient(
    process.env.SUPABASE_URL!.trim(),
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
