import { NextResponse } from "next/server";
import {
  rejectStorageRequest,
  supabaseStorageAdmin,
} from "../../../../../../lib/storageAdmin";
import {
  compressImage,
  QUALITY_LEVELS,
  UnsupportedImageError,
} from "../../../../../../lib/imageCompression";

import {
  R2_UPLOAD_BUCKETS,
  getR2Buffer,
  headR2Size,
  isR2Configured,
  putR2Object,
} from "../../../../../../lib/r2";

export const runtime = "nodejs";
export const maxDuration = 60;

// Keeps the preview response under common serverless body limits.
const PREVIEW_MAX_BYTES = 3 * 1024 * 1024;

function fail(error, status) {
  return NextResponse.json({ success: false, error }, { status });
}

// POST { path, quality, resize, replace, expectedSize }
// Without replace: true nothing is written; the result is only previewed.
export async function POST(request, { params }) {
  try {
    const rejected = await rejectStorageRequest(request);
    if (rejected) return rejected;

    const { bucket } = await params;
    const body = await request.json().catch(() => null);
    const {
      path,
      quality = "medium",
      resize,
      replace,
      expectedSize,
      source,
    } = body ?? {};

    if (typeof path !== "string" || !path || path.split("/").includes("..")) {
      return fail("A valid file path is required.", 400);
    }
    if (!Object.hasOwn(QUALITY_LEVELS, quality)) {
      return fail("Unknown quality level.", 400);
    }

    const storage = supabaseStorageAdmin.storage.from(bucket);

    // A file on R2 wins over a leftover Supabase copy.
    const r2Key = `${bucket}/${path}`;
    // When the page says which storage the file is in, trust that.
    const r2Size =
      source !== "supabase" &&
      isR2Configured() &&
      Object.hasOwn(R2_UPLOAD_BUCKETS, bucket)
        ? await headR2Size(r2Key)
        : null;
    if (source === "r2" && r2Size === null) return fail("File not found in R2.", 404);
    const onR2 = r2Size !== null;

    let input;
    let info;
    if (onR2) {
      info = { size: r2Size };
      input = await getR2Buffer(r2Key);
    } else {
      // info() reads the current object, so a stale cached copy is detected below.
      const { data, error: infoError } = await storage.info(path);
      if (infoError) return fail("File not found in storage.", 404);
      info = data;

      const { data: blob, error: downloadError } = await storage.download(path);
      if (downloadError) return fail("The file could not be downloaded.", 502);
      input = Buffer.from(await blob.arrayBuffer());
    }

    if (input.length !== info.size) {
      return fail(
        "Storage is still serving an older copy of this file. Try again later.",
        409
      );
    }
    if (replace && input.length !== expectedSize) {
      return fail("The file changed since the preview. Preview it again.", 409);
    }

    const result = await compressImage(input, { quality, resize: resize === true });
    const summary = {
      originalSize: input.length,
      newSize: result.buffer.length,
      width: result.width,
      height: result.height,
      worthReplacing: result.worthReplacing,
    };

    if (!replace) {
      const preview =
        result.buffer.length <= PREVIEW_MAX_BYTES
          ? `data:${result.contentType};base64,${result.buffer.toString("base64")}`
          : null;
      return NextResponse.json({ success: true, data: { ...summary, preview } });
    }

    if (!result.worthReplacing) {
      return fail("The saving is too small to replace this file.", 422);
    }

    // Overwrites the object at the same path.
    if (onR2) {
      try {
        await putR2Object(bucket, path, result.buffer, result.contentType);
      } catch (uploadError) {
        console.error("Compress upload to R2 failed:", uploadError.message);
        return fail("The compressed file could not be saved.", 502);
      }
    } else {
      const { error: uploadError } = await storage.update(path, result.buffer, {
        contentType: result.contentType,
        cacheControl: "3600",
        upsert: true,
      });
      if (uploadError) {
        console.error("Compress upload failed:", uploadError.message);
        return fail("The compressed file could not be saved.", 502);
      }
    }

    console.log(
      `Storage compress: ${bucket} ${input.length} -> ${result.buffer.length} bytes`
    );
    return NextResponse.json({ success: true, data: summary });
  } catch (err) {
    if (err instanceof UnsupportedImageError) return fail(err.message, 422);
    console.error("POST storage compress error:", err);
    return fail("Compression failed.", 500);
  }
}
