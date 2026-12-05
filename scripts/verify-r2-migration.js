#!/usr/bin/env node
/**
 * Read-only check of an R2 migration. Uses the newest manifest in
 * scripts/r2-migration-output/ (the files that were copied).
 *
 * 1. every copied file exists in R2 with the same size as the Supabase original
 * 2. no database row still links to the Supabase URL of a copied file
 * 3. every R2 link stored in the database opens through the public URL
 */
const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local"), quiet: true });
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });
const { createClient } = require("@supabase/supabase-js");
const { S3Client, HeadObjectCommand } = require("@aws-sdk/client-s3");

const TABLES = [
  "documents", "feedbacks", "student_visa", "work_visa",
  "applications", "messages", "job_seekers", "german_life_blog_posts",
];
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
});
const BUCKET = process.env.R2_BUCKET;
const PUBLIC = process.env.R2_PUBLIC_URL.replace(/\/+$/, "");
const HOST = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host.replace(/\./g, "\\.");

const dir = path.join(__dirname, "r2-migration-output");
const manifests = fs.readdirSync(dir).filter((f) => f.startsWith("manifest-")).sort();
const manifestName = manifests[manifests.length - 1];
const copied = JSON.parse(fs.readFileSync(path.join(dir, manifestName), "utf8")).copied;
const copiedSet = new Set(copied);

async function pool(items, worker, size = 8) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (i < items.length) { const n = i++; out[n] = await worker(items[n]); }
  }));
  return out;
}

async function fetchAll(table) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select("*").range(from, from + 999);
    if (error) return [];
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

(async () => {
  console.log(`Manifest: ${manifestName} (${copied.length} copied files)\n`);

  // 1. size match
  const problems1 = [];
  await pool(copied, async (key) => {
    const slash = key.indexOf("/");
    const bucket = key.slice(0, slash), p = key.slice(slash + 1);
    try {
      const head = await r2.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
      const { data, error } = await supabase.storage.from(bucket).info(p);
      if (error) return problems1.push(`${key}: source not readable (${error.message})`);
      if (head.ContentLength !== data.size) problems1.push(`${key}: size R2 ${head.ContentLength} vs Supabase ${data.size}`);
    } catch (e) {
      problems1.push(`${key}: ${e.name || e.message}`);
    }
  });
  console.log(`1. R2 copies match originals: ${copied.length - problems1.length}/${copied.length}`);
  problems1.slice(0, 10).forEach((p) => console.log("   PROBLEM", p));

  // 2 + 3. database
  const supaRe = new RegExp(`https?://${HOST}/storage/v1/object/(?:public/)?([^"\\s'?#\\\\)<>]+)`, "g");
  const r2Re = new RegExp(`${PUBLIC.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/([^"\\s'?#\\\\)<>]+)`, "g");
  const stale = [];
  const r2Links = new Map();
  let supabaseLeft = 0;
  for (const table of TABLES) {
    for (const row of await fetchAll(table)) {
      const text = JSON.stringify(row);
      for (const m of text.matchAll(supaRe)) {
        let key = m[1]; try { key = decodeURIComponent(key); } catch {}
        if (copiedSet.has(key)) stale.push(`${table} #${row.id}: ${key}`); else supabaseLeft++;
      }
      for (const m of text.matchAll(r2Re)) {
        let key = m[1]; try { key = decodeURIComponent(key); } catch {}
        r2Links.set(`${PUBLIC}/${m[1]}`, { key, where: `${table} #${row.id}` });
      }
    }
  }
  console.log(`2. Rows still linking to a copied file's Supabase URL: ${stale.length}`);
  stale.slice(0, 10).forEach((s) => console.log("   STALE", s));
  console.log(`   (other Supabase links to files that were not migrated: ${supabaseLeft}, expected)`);

  const bad = [];
  await pool([...r2Links.entries()], async ([url, info]) => {
    try {
      const res = await fetch(url, { method: "HEAD" });
      if (!res.ok) bad.push(`${info.where}: HTTP ${res.status} ${url}`);
    } catch (e) {
      bad.push(`${info.where}: ${e.message} ${url}`);
    }
  });
  console.log(`3. R2 links in the database that open: ${r2Links.size - bad.length}/${r2Links.size}`);
  bad.slice(0, 10).forEach((b) => console.log("   BROKEN", b));

  const ok = !problems1.length && !stale.length && !bad.length;
  console.log(ok ? "\nRESULT: ALL CLEAR" : "\nRESULT: PROBLEMS FOUND, do not delete");
  process.exit(ok ? 0 : 1);
})();
