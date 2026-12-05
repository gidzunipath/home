// Browser-side upload to Cloudflare R2 through a presigned URL.
// Returns the public URL to store in the database.
//
// Note: the file bytes go straight to R2, so the R2 bucket needs a CORS rule
// that allows PUT from this site's origin (see README note in the PR / script).
export async function uploadToR2({ bucket, path, file, onProgress }) {
  const contentType = file.type || "application/octet-stream";

  const presign = await fetch("/api/r2/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bucket, path, contentType, size: file.size }),
  });
  const result = await presign.json().catch(() => ({}));
  if (!presign.ok || !result.success) {
    throw new Error(result.error || "Could not start the upload.");
  }

  // XHR (not fetch) so upload progress is available.
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", result.uploadUrl);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (event) => {
      if (onProgress && event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Upload failed (${xhr.status}).`));
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
    xhr.send(file);
  });

  return result.publicUrl;
}
