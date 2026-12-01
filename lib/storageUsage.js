// Builds a read-only usage report for Supabase Storage.
// Server-side only: pass a service-role client.

const PAGE_SIZE = 1000;
const CONCURRENCY = 8;
const LARGEST_LIMIT = 25;
const FOLDER_LIMIT = 15;
const MONTHS = 12;
const SIGNED_URL_SECONDS = 60 * 60;
const PLACEHOLDER_FILES = new Set([".emptyFolderPlaceholder", ".placeholder"]);

const TYPE_BY_EXTENSION = {
  Images: ["jpg", "jpeg", "png", "gif", "webp", "svg", "heic", "avif", "bmp"],
  PDF: ["pdf"],
  Documents: ["doc", "docx", "odt", "rtf", "txt", "ppt", "pptx"],
  Spreadsheets: ["xls", "xlsx", "csv", "ods"],
  Video: ["mp4", "mov", "webm", "avi", "mkv"],
  Audio: ["mp3", "wav", "ogg", "m4a"],
  Archives: ["zip", "rar", "7z", "gz"],
};

function fileType(name) {
  const extension = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  const match = Object.entries(TYPE_BY_EXTENSION).find(([, list]) =>
    list.includes(extension)
  );
  return match ? match[0] : "Other";
}

// Walks every folder in a bucket. The Storage API lists one folder level at a time.
async function listBucketFiles(client, bucket) {
  const files = [];
  let folders = [""];

  const listFolder = async (prefix) => {
    const subfolders = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await client.storage.from(bucket).list(prefix, {
        limit: PAGE_SIZE,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) throw error;

      for (const entry of data) {
        const path = prefix ? `${prefix}/${entry.name}` : entry.name;
        // Folders come back without an id or metadata.
        if (!entry.id) {
          subfolders.push(path);
        } else if (!PLACEHOLDER_FILES.has(entry.name)) {
          files.push({
            bucket,
            path,
            size: Number(entry.metadata?.size) || 0,
            createdAt: entry.created_at || null,
          });
        }
      }

      if (data.length < PAGE_SIZE) return subfolders;
    }
  };

  while (folders.length > 0) {
    const next = [];
    for (let i = 0; i < folders.length; i += CONCURRENCY) {
      const results = await Promise.all(
        folders.slice(i, i + CONCURRENCY).map(listFolder)
      );
      results.forEach((subfolders) => next.push(...subfolders));
    }
    folders = next;
  }

  return files;
}

function groupBy(files, keyOf) {
  const groups = new Map();
  for (const file of files) {
    const key = keyOf(file);
    const group = groups.get(key) || { name: key, files: 0, bytes: 0 };
    group.files += 1;
    group.bytes += file.size;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.bytes - a.bytes);
}

function monthlyUploads(files, now) {
  const months = [];
  for (let back = MONTHS - 1; back >= 0; back -= 1) {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)
    );
    months.push({ month: date.toISOString().slice(0, 7), files: 0, bytes: 0 });
  }
  const byMonth = new Map(months.map((m) => [m.month, m]));
  for (const file of files) {
    const entry = byMonth.get(file.createdAt?.slice(0, 7));
    if (entry) {
      entry.files += 1;
      entry.bytes += file.size;
    }
  }
  return months;
}

function summarize(files, now) {
  const bytes = files.reduce((total, file) => total + file.size, 0);
  const folders = groupBy(files, (file) => {
    const folder = file.path.includes("/") ? file.path.split("/")[0] : "(root)";
    return `${file.bucket}/${folder}`;
  });
  const lastUpload = files.reduce(
    (latest, file) =>
      file.createdAt && (!latest || file.createdAt > latest)
        ? file.createdAt
        : latest,
    null
  );

  return {
    files: files.length,
    bytes,
    averageBytes: files.length ? Math.round(bytes / files.length) : 0,
    lastUpload,
    types: groupBy(files, (file) => fileType(file.path)),
    folders: folders.slice(0, FOLDER_LIMIT),
    folderCount: folders.length,
    largest: [...files].sort((a, b) => b.size - a.size).slice(0, LARGEST_LIMIT),
    monthly: monthlyUploads(files, now),
  };
}

// Encodes each path segment so names containing "#", "?" or "%" still open.
function publicFileUrl(client, bucket, path) {
  const base = client.storage.from(bucket).getPublicUrl("").data.publicUrl;
  return base + path.split("/").map(encodeURIComponent).join("/");
}

// A file can be listed while its content is gone, so check that the link opens.
// Network errors are not treated as missing.
async function isMissing(url) {
  try {
    const response = await fetch(url, { method: "HEAD", cache: "no-store" });
    return response.status === 400 || response.status === 404;
  } catch {
    return false;
  }
}

async function addFileUrl(client, file, isPublic) {
  if (isPublic) {
    const url = publicFileUrl(client, file.bucket, file.path);
    file.missing = await isMissing(url);
    file.url = file.missing ? null : url;
    return;
  }
  // Private buckets need a temporary signed link.
  const { data, error } = await client.storage
    .from(file.bucket)
    .createSignedUrl(file.path, SIGNED_URL_SECONDS);
  file.missing = error?.message === "Object not found";
  file.url = data?.signedUrl || null;
}

async function addFileUrls(client, files, publicBuckets) {
  for (let i = 0; i < files.length; i += CONCURRENCY) {
    await Promise.all(
      files
        .slice(i, i + CONCURRENCY)
        .map((file) =>
          addFileUrl(client, file, publicBuckets.has(file.bucket))
        )
    );
  }
}

// Every file in one bucket, each with a link. Returns null for an unknown bucket.
// Links are not checked here: that would mean one request per file.
export async function getBucketFiles(client, bucketName) {
  const { data: buckets, error } = await client.storage.listBuckets();
  if (error) throw error;
  const bucket = buckets.find((item) => item.name === bucketName);
  if (!bucket) return null;

  const files = (await listBucketFiles(client, bucket.name)).map((file) => ({
    path: file.path,
    size: file.size,
    createdAt: file.createdAt,
    type: fileType(file.path),
    url: bucket.public ? publicFileUrl(client, bucket.name, file.path) : null,
  }));

  if (!bucket.public) {
    for (let i = 0; i < files.length; i += PAGE_SIZE) {
      const chunk = files.slice(i, i + PAGE_SIZE);
      const { data, error: signError } = await client.storage
        .from(bucket.name)
        .createSignedUrls(
          chunk.map((file) => file.path),
          SIGNED_URL_SECONDS
        );
      if (signError) throw signError;
      const urls = new Map(data.map((item) => [item.path, item.signedUrl]));
      chunk.forEach((file) => {
        file.url = urls.get(file.path) || null;
      });
    }
  }

  return { name: bucket.name, public: Boolean(bucket.public), files };
}

export async function getStorageUsage(client, now = new Date()) {
  const { data: buckets, error } = await client.storage.listBuckets();
  if (error) throw error;

  const allFiles = [];
  const results = [];

  // One bucket at a time keeps the number of parallel requests bounded.
  for (const bucket of buckets) {
    const info = { name: bucket.name, public: Boolean(bucket.public) };
    try {
      const files = await listBucketFiles(client, bucket.name);
      files.forEach((file) => allFiles.push(file));
      results.push({ ...info, ...summarize(files, now) });
    } catch (bucketError) {
      console.error(`Storage usage: ${bucket.name} failed:`, bucketError.message);
      results.push({ ...info, ...summarize([], now), error: bucketError.message });
    }
  }

  const total = summarize(allFiles, now);
  // The lists share file objects, so a Set avoids building a link twice.
  const listed = new Set(
    [total, ...results].flatMap((summary) => summary.largest)
  );
  const publicBuckets = new Set(
    buckets.filter((bucket) => bucket.public).map((bucket) => bucket.name)
  );
  await addFileUrls(client, [...listed], publicBuckets);

  return {
    generatedAt: now.toISOString(),
    total,
    buckets: results.sort((a, b) => b.bytes - a.bytes),
  };
}
