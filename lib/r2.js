// Cloudflare R2 (S3-compatible) helpers. Server-side only.
//
// Objects are stored in ONE R2 bucket under "<logical-bucket>/<path>", which is
// the same "bucket/path" key format the Supabase storage tools already use.
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Logical buckets that may be written to R2 from the browser.
export const R2_UPLOAD_BUCKETS = {
  documents: { maxBytes: 10 * 1024 * 1024 },
  student_visa_files: { maxBytes: 15 * 1024 * 1024 },
  work_visa_files: { maxBytes: 15 * 1024 * 1024 },
  career_resumes: { maxBytes: 10 * 1024 * 1024 },
  blog_images: { maxBytes: 10 * 1024 * 1024 },
};

const PRESIGN_SECONDS = 5 * 60;

let client;

export function isR2Configured() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET &&
      process.env.R2_PUBLIC_URL
  );
}

export function getR2Client() {
  if (!isR2Configured()) throw new Error("R2 is not configured.");
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return client;
}

const encodePath = (path) => path.split("/").map(encodeURIComponent).join("/");

export function r2PublicBase() {
  return (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
}

export function r2Key(bucket, path) {
  return `${bucket}/${path}`;
}

export function r2PublicUrl(bucket, path) {
  return `${r2PublicBase()}/${encodePath(r2Key(bucket, path))}`;
}

// "bucket/path" when the URL points at our R2 public domain, otherwise null.
export function r2KeyFromUrl(url) {
  const base = r2PublicBase();
  if (!base || typeof url !== "string" || !url.startsWith(`${base}/`)) return null;
  try {
    return decodeURIComponent(url.slice(base.length + 1).split(/[?#]/)[0]);
  } catch {
    return null;
  }
}

// Rejects anything that could escape the bucket folder.
export function isSafePath(path) {
  return (
    typeof path === "string" &&
    path.length > 0 &&
    path.length <= 300 &&
    !path.startsWith("/") &&
    !path.split("/").some((part) => part === ".." || part === "." || part === "")
  );
}

export async function presignUpload(bucket, path, contentType) {
  const command = new PutObjectCommand({
    Bucket: process.env.R2_BUCKET,
    Key: r2Key(bucket, path),
    ContentType: contentType || "application/octet-stream",
    CacheControl: "public, max-age=3600",
  });
  const uploadUrl = await getSignedUrl(getR2Client(), command, {
    expiresIn: PRESIGN_SECONDS,
  });
  return { uploadUrl, publicUrl: r2PublicUrl(bucket, path) };
}

export async function putR2Object(bucket, path, body, contentType) {
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET,
      Key: r2Key(bucket, path),
      Body: body,
      ContentType: contentType || "application/octet-stream",
      CacheControl: "public, max-age=3600",
    })
  );
  return r2PublicUrl(bucket, path);
}

export async function deleteR2Object(key) {
  await getR2Client().send(
    new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key })
  );
}

export async function deleteR2Objects(keys) {
  const unique = [...new Set(keys.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 1000) {
    await getR2Client().send(
      new DeleteObjectsCommand({
        Bucket: process.env.R2_BUCKET,
        Delete: { Objects: unique.slice(i, i + 1000).map((Key) => ({ Key })) },
      })
    );
  }
}

// Every object in the R2 bucket, shaped like the Supabase file lists:
// { bucket, path, size, createdAt, url, source: "r2" }.
export async function listR2Files() {
  const files = [];
  let token;
  do {
    const page = await getR2Client().send(
      new ListObjectsV2Command({
        Bucket: process.env.R2_BUCKET,
        ContinuationToken: token,
      })
    );
    for (const object of page.Contents || []) {
      const slash = object.Key.indexOf("/");
      // Keys without a "<bucket>/" folder are not ours.
      if (slash <= 0 || object.Key.endsWith("/")) continue;
      const bucket = object.Key.slice(0, slash);
      const path = object.Key.slice(slash + 1);
      files.push({
        bucket,
        path,
        size: object.Size || 0,
        createdAt: object.LastModified ? object.LastModified.toISOString() : null,
        url: r2PublicUrl(bucket, path),
        source: "r2",
      });
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return files;
}

// Size in bytes, or null when the object does not exist.
export async function headR2Size(key) {
  try {
    const head = await getR2Client().send(
      new HeadObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key })
    );
    return head.ContentLength ?? 0;
  } catch (error) {
    if (error.$metadata?.httpStatusCode === 404 || error.name === "NotFound") return null;
    throw error;
  }
}

export async function getR2Buffer(key) {
  const result = await getR2Client().send(
    new GetObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key })
  );
  return Buffer.from(await result.Body.transformToByteArray());
}
