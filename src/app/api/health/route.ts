import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "dat-english-class",
    timestamp: new Date().toISOString(),
  });
}
