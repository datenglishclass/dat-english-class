import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  ensureBootstrapped();
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}
