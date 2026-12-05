import { NextResponse } from "next/server";
import {
  rejectStorageRequest,
  supabaseStorageAdmin,
} from "../../../../../lib/storageAdmin";
import { getBucketFiles } from "../../../../../lib/storageUsage";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request, { params }) {
  try {
    const rejected = await rejectStorageRequest(request);
    if (rejected) return rejected;

    const { bucket } = await params;
    const requested = new URL(request.url).searchParams.get("source");
    const source = ["supabase", "r2"].includes(requested) ? requested : "all";
    const data = await getBucketFiles(supabaseStorageAdmin, bucket, source);
    if (!data) {
      return NextResponse.json(
        { success: false, error: "Bucket not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, data },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/admin/storage-usage/[bucket] error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to list files" },
      { status: 500 }
    );
  }
}
