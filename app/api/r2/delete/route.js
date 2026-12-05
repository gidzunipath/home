import { NextResponse } from "next/server";
import { requireAdminAuth } from "../../../../lib/adminAuth";
import {
  R2_UPLOAD_BUCKETS,
  deleteR2Object,
  isR2Configured,
  r2KeyFromUrl,
} from "../../../../lib/r2";

// Admin-only: deletes one file from R2 given its public URL.
// Replies { handled: false } for URLs that are not R2 files (e.g. old Supabase
// links) so the caller can fall back to the old delete path.
export async function POST(request) {
  const auth = await requireAdminAuth(request);
  if (!auth.isAuthorized) return auth.response;

  try {
    const { url } = await request.json();
    const key = isR2Configured() ? r2KeyFromUrl(url) : null;
    if (!key || !Object.hasOwn(R2_UPLOAD_BUCKETS, key.split("/")[0])) {
      return NextResponse.json({ success: true, handled: false });
    }

    await deleteR2Object(key);
    return NextResponse.json({ success: true, handled: true });
  } catch (error) {
    console.error("R2 delete error:", error);
    return NextResponse.json(
      { success: false, error: "Could not delete the file." },
      { status: 500 }
    );
  }
}
