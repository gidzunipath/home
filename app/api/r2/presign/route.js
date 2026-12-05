import { NextResponse } from "next/server";
import {
  R2_UPLOAD_BUCKETS,
  isR2Configured,
  isSafePath,
  presignUpload,
} from "../../../../lib/r2";

// Hands the browser a short-lived URL to PUT one file straight into R2.
// Applicants upload before they have an account, so this route is public: it is
// limited to known buckets, a size cap per bucket, and the exact content type
// that was requested (the signature covers it).
export async function POST(request) {
  try {
    if (!isR2Configured()) {
      return NextResponse.json(
        { success: false, error: "File storage is not configured." },
        { status: 503 }
      );
    }

    const { bucket, path, contentType, size } = await request.json();
    const rules = Object.hasOwn(R2_UPLOAD_BUCKETS, bucket)
      ? R2_UPLOAD_BUCKETS[bucket]
      : null;

    if (!rules || !isSafePath(path)) {
      return NextResponse.json(
        { success: false, error: "Invalid upload request." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(size) || size <= 0 || size > rules.maxBytes) {
      return NextResponse.json(
        { success: false, error: "File is too large." },
        { status: 413 }
      );
    }

    const { uploadUrl, publicUrl } = await presignUpload(bucket, path, contentType);
    return NextResponse.json({ success: true, uploadUrl, publicUrl });
  } catch (error) {
    console.error("R2 presign error:", error);
    return NextResponse.json(
      { success: false, error: "Could not start the upload." },
      { status: 500 }
    );
  }
}
