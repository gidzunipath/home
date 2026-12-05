import { NextResponse } from "next/server";
import {
  rejectStorageRequest,
  supabaseStorageAdmin,
} from "../../../../lib/storageAdmin";
import { getStorageUsage } from "../../../../lib/storageUsage";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request) {
  try {
    const rejected = await rejectStorageRequest(request);
    if (rejected) return rejected;

    const requested = new URL(request.url).searchParams.get("source");
    const source = ["supabase", "r2"].includes(requested) ? requested : "all";
    const usage = await getStorageUsage(supabaseStorageAdmin, new Date(), source);

    // Optional: the Storage API does not expose the plan quota.
    const limitGb = Number(process.env.SUPABASE_STORAGE_LIMIT_GB);

    return NextResponse.json(
      {
        success: true,
        data: {
          ...usage,
          limitBytes:
            limitGb > 0 && source !== "r2" ? limitGb * 1024 ** 3 : null,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/admin/storage-usage error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to read storage usage" },
      { status: 500 }
    );
  }
}
