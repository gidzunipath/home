#!/usr/bin/env node
/**
 * Moves the most recently uploaded files from Supabase Storage to Cloudflare R2
 * and rewrites the links stored in the database so they keep working.
 *
 *   node scripts/migrate-to-r2.js                 # dry run: shows what would move
 *   node scripts/migrate-to-r2.js --apply         # copy, verify, rewrite DB links
 *   node scripts/migrate-to-r2.js --apply --delete-source
 *                                                 # ...and delete from Supabase afterwards
 *
 * Options:
 *   --mb <n>          size budget, newest files first (default 400)
 *   --buckets a,b     limit to these Supabase buckets
 *   --concurrency <n> parallel transfers (default 4)
 *
 * Safe to re-run: files already in R2 with the same size are skipped, and links
 * already rewritten no longer match. Original DB values are saved to
 * scripts/r2-migration-output/ before any row is changed.
 *
 * Needs in .env / .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL
 */
const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const { createClient } = require("@supabase/supabase-js");
const {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
} = require("@aws-sdk/client-s3");

const ALL_BUCKETS = [
  "documents",
  "student_visa_files",
  "work_visa_files",
  "career_resumes",
  "blog_images",
];
// Tables that can hold links to storage files.
const TABLES = [
  "documents",
  "feedbacks",
  "student_visa",
  "work_visa",
  "applications",
  "messages",
  "job_seekers",
  "german_life_blog_posts",
];
const PLACEHOLDERS = new Set([".emptyFolderPlaceholder", ".placeholder"]);
const PAGE = 1000;

// ---------- args ----------
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
};
const APPLY = flag("apply");
const DELETE_SOURCE = flag("delete-source");
const BUDGET_BYTES = Number(option("mb", "400")) * 1024 * 1024;
const CONCURRENCY = Math.max(1, Number(option("concurrency", "4")));
const BUCKETS = option("buckets", ALL_BUCKETS.join(",")).split(",").map((b) => b.trim());

if (DELETE_SOURCE && !APPLY) {
  console.error("--delete-source only works together with --apply.");
  process.exit(1);
}
if (!Number.isFinite(BUDGET_BYTES) || BUDGET_BYTES <= 0) {
  console.error("--mb must be a positive number.");
  process.exit(1);
}

// ---------- config ----------
const need = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "R2_PUBLIC_URL",
];
const missing = need.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);
const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});
const R2_BUCKET = process.env.R2_BUCKET;
const R2_PUBLIC = process.env.R2_PUBLIC_URL.replace(/\/+$/, "");
const SUPABASE_HOST = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host;

const encodePath = (p) => p.split("/").map(encodeURIComponent).join("/");
const r2UrlFor = (key) => `${R2_PUBLIC}/${encodePath(key)}`;
const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1);

// ---------- listing ----------
async function listBucket(bucket) {
  const files = [];
  let folders = [""];
  while (folders.length) {
    const next = [];
    for (const prefix of folders) {
      for (let offset = 0; ; offset += PAGE) {
        const { data, error } = await supabase.storage.from(bucket).list(prefix, {
          limit: PAGE,
          offset,
          sortBy: { column: "name", order: "asc" },
        });
        if (error) throw new Error(`${bucket}: ${error.message}`);
        for (const entry of data) {
          const p = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (!entry.id) next.push(p); // folder
          else if (!PLACEHOLDERS.has(entry.name)) {
            files.push({
              bucket,
              path: p,
              key: `${bucket}/${p}`,
              size: Number(entry.metadata?.size) || 0,
              mime: entry.metadata?.mimetype || "application/octet-stream",
              createdAt: entry.created_at || entry.updated_at || "",
            });
          }
        }
        if (data.length < PAGE) break;
      }
    }
    folders = next;
  }
  return files;
}

// ---------- copy ----------
async function existsInR2(key, size) {
  try {
    const head = await r2.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key }));
    return head.ContentLength === size;
  } catch (error) {
    if (error.$metadata?.httpStatusCode === 404 || error.name === "NotFound") return false;
    throw error;
  }
}

async function copyOne(file) {
  if (await existsInR2(file.key, file.size)) return "skipped";

  const { data, error } = await supabase.storage.from(file.bucket).download(file.path);
  if (error) throw new Error(`download failed: ${error.message}`);
  const body = Buffer.from(await data.arrayBuffer());

  await r2.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: file.key,
      Body: body,
      ContentType: file.mime,
      CacheControl: "public, max-age=3600",
    })
  );

  // Never trust the upload blindly: confirm R2 holds the same number of bytes.
  const head = await r2.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: file.key }));
  if (head.ContentLength !== body.length) {
    throw new Error(`size mismatch (R2 ${head.ContentLength} vs ${body.length})`);
  }
  return "copied";
}

async function runPool(items, worker) {
  const results = [];
  let index = 0;
  const lane = async () => {
    while (index < items.length) {
      const i = index++;
      results[i] = await worker(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, lane));
  return results;
}

// ---------- database link rewrite ----------
function makeRewriter(movedKeys) {
  const host = SUPABASE_HOST.replace(/\./g, "\\.");
  const pattern = new RegExp(
    `https?://${host}/storage/v1/object/(?:public/)?([^"\\s'?#\\\\)<>]+)`,
    "g"
  );
  let hits = 0;
  const rewrite = (text) =>
    text.replace(pattern, (whole, raw) => {
      let key;
      try {
        key = decodeURIComponent(raw);
      } catch {
        key = raw;
      }
      if (!movedKeys.has(key)) return whole;
      hits += 1;
      return r2UrlFor(key);
    });
  return { rewrite, hits: () => hits };
}

async function fetchAll(table) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .range(from, from + PAGE - 1);
    if (error) return { error };
    rows.push(...data);
    if (data.length < PAGE) return { rows };
  }
}

async function rewriteDatabase(movedKeys, backupFile) {
  const { rewrite, hits } = makeRewriter(movedKeys);
  let rowsChanged = 0;

  for (const table of TABLES) {
    const { rows, error } = await fetchAll(table);
    if (error) {
      console.warn(`  ${table}: skipped (${error.message})`);
      continue;
    }

    let tableChanges = 0;
    for (const row of rows) {
      const patch = {};
      for (const [column, value] of Object.entries(row)) {
        if (value == null) continue;
        if (typeof value === "string") {
          const next = rewrite(value);
          if (next !== value) patch[column] = next;
        } else if (typeof value === "object") {
          const before = JSON.stringify(value);
          const after = rewrite(before);
          if (after !== before) patch[column] = JSON.parse(after);
        }
      }
      if (!Object.keys(patch).length) continue;

      const original = Object.fromEntries(Object.keys(patch).map((c) => [c, row[c]]));
      fs.appendFileSync(
        backupFile,
        JSON.stringify({ table, id: row.id, original }) + "\n"
      );
      const { error: updateError } = await supabase.from(table).update(patch).eq("id", row.id);
      if (updateError) {
        console.error(`  ${table} #${row.id}: update failed: ${updateError.message}`);
        process.exitCode = 1;
      } else {
        tableChanges += 1;
      }
    }
    rowsChanged += tableChanges;
    console.log(`  ${table}: ${tableChanges} row(s) updated (${rows.length} checked)`);
  }
  return { rowsChanged, linksRewritten: hits() };
}

// ---------- main ----------
async function main() {
  console.log(APPLY ? "MODE: APPLY" : "MODE: DRY RUN (nothing will be changed)");
  console.log(`Budget: ${mb(BUDGET_BYTES)} MB, newest first. Buckets: ${BUCKETS.join(", ")}\n`);

  const all = [];
  for (const bucket of BUCKETS) {
    try {
      const files = await listBucket(bucket);
      console.log(`  ${bucket}: ${files.length} files, ${mb(files.reduce((t, f) => t + f.size, 0))} MB`);
      all.push(...files);
    } catch (error) {
      console.warn(`  ${bucket}: skipped (${error.message})`);
    }
  }

  // Newest first; stop at the first file that no longer fits so the moved set
  // is a clean "everything since <date>".
  all.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  const selected = [];
  let total = 0;
  for (const file of all) {
    if (total + file.size > BUDGET_BYTES) break;
    selected.push(file);
    total += file.size;
  }

  console.log(
    `\nSelected ${selected.length} of ${all.length} files = ${mb(total)} MB` +
      (selected.length ? ` (back to ${selected[selected.length - 1].createdAt})` : "")
  );
  if (!APPLY) {
    selected.slice(0, 15).forEach((f) => console.log(`  ${f.createdAt.slice(0, 10)}  ${mb(f.size).padStart(6)} MB  ${f.key}`));
    if (selected.length > 15) console.log(`  ... and ${selected.length - 15} more`);
    console.log("\nRe-run with --apply to perform the move.");
    return;
  }
  if (!selected.length) return;

  const outDir = path.join(__dirname, "r2-migration-output");
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupFile = path.join(outDir, `db-backup-${stamp}.jsonl`);
  const manifestFile = path.join(outDir, `manifest-${stamp}.json`);

  // 1. Copy + verify
  console.log("\nCopying to R2...");
  let done = 0;
  const failed = [];
  const copied = new Set();
  await runPool(selected, async (file) => {
    try {
      const result = await copyOne(file);
      copied.add(file.key);
      done += 1;
      if (done % 25 === 0 || done === selected.length) {
        console.log(`  ${done}/${selected.length} (${result})`);
      }
    } catch (error) {
      failed.push({ key: file.key, error: error.message });
      console.error(`  FAILED ${file.key}: ${error.message}`);
    }
  });
  fs.writeFileSync(manifestFile, JSON.stringify({ copied: [...copied], failed }, null, 2));

  // 2. Rewrite DB links, only for files that are verified in R2
  console.log("\nRewriting database links...");
  const result = await rewriteDatabase(copied, backupFile);
  console.log(`  ${result.linksRewritten} link(s) rewritten in ${result.rowsChanged} row(s)`);

  // 3. Optionally remove the originals
  if (DELETE_SOURCE) {
    if (failed.length) {
      console.log("\nSome copies failed; NOT deleting any source files.");
    } else {
      console.log("\nDeleting originals from Supabase...");
      for (const bucket of BUCKETS) {
        const paths = selected.filter((f) => f.bucket === bucket).map((f) => f.path);
        for (let i = 0; i < paths.length; i += 100) {
          const { error } = await supabase.storage.from(bucket).remove(paths.slice(i, i + 100));
          if (error) console.error(`  ${bucket}: ${error.message}`);
        }
      }
    }
  } else {
    console.log("\nOriginals left in Supabase. Re-run with --delete-source to free the space.");
  }

  console.log(`\nDone. Copied ${copied.size}, failed ${failed.length}.`);
  console.log(`Manifest: ${manifestFile}`);
  console.log(`DB backup (original values): ${backupFile}`);
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
