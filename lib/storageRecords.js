// Storage used by each application and entry, and deletion of both.
// Server-side only: pass a service-role client.
import { getBucketFiles } from "./storageUsage";
import { deletedFileUrl, isDeletedFile, readDeletedFile } from "./deletedFile";
import { deleteR2Objects, r2KeyFromUrl } from "./r2";

const PAGE_SIZE = 1000;
const REMOVE_CHUNK = 100;
const BUCKETS = ["documents", "student_visa_files", "work_visa_files"];
// Rows that belong to an application and are deleted with it.
const APPLICATION_CHILDREN = ["documents", "universities", "options", "messages"];

export const RECORD_KINDS = {
  applications: { table: "applications", label: "Application" },
  student: { table: "student_visa", label: "Student entry" },
  work: { table: "work_visa", label: "Work entry" },
};

export class RecordError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export const normalizeName = (name) => String(name).replace(/\s+/g, " ").trim();

async function fetchRows(client, table, columns = "*", filter) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = client.from(table).select(columns).order("id").range(from, from + PAGE_SIZE - 1);
    if (filter) query = query.eq(filter.column, filter.value);
    const { data, error } = await query;
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

const looksLikeJson = (text) => /^\s*[[{]/.test(text);

function tryParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// Visits every string in a value, including strings inside JSON-encoded text,
// and returns a copy with each string replaced by visit()'s result.
function mapStrings(value, visit, path = []) {
  if (typeof value === "string") {
    const parsed = looksLikeJson(value) ? tryParse(value) : undefined;
    if (parsed !== undefined) {
      return JSON.stringify(mapStrings(parsed, visit, path));
    }
    return visit(value, path);
  }
  if (Array.isArray(value)) {
    return value.map((item) => mapStrings(item, visit, path));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        mapStrings(item, visit, [...path, key]),
      ])
    );
  }
  return value;
}

// "bucket/path" for a link to this project's storage, otherwise null.
export function storageKey(url, host) {
  if (typeof url !== "string") return null;
  const r2Key = r2KeyFromUrl(url.trim());
  if (r2Key) return r2Key;
  let parsed;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.host !== host) return null;
  const match = url.trim().match(/\/storage\/v1\/object\/(?:public\/|sign\/)?([^?#]+)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

// Every file link (live or already deleted) held by one row.
function fileLinks(value, host) {
  const links = [];
  mapStrings(value, (text, path) => {
    if (isDeletedFile(text)) {
      const { key, deletedOn } = readDeletedFile(text);
      links.push({ key, deletedOn, label: path.join(" › ") });
    } else {
      const key = storageKey(text, host);
      if (key) links.push({ key, label: path.join(" › ") });
    }
    return text;
  });
  return links;
}

function entryData(row) {
  let data = Array.isArray(row.data) ? row.data[0] : row.data;
  if (typeof data === "string") data = tryParse(data);
  return data && typeof data === "object" ? data : {};
}

const latest = (...dates) =>
  dates
    .filter((date) => date && !Number.isNaN(Date.parse(date)))
    .map((date) => new Date(date).toISOString())
    .sort()
    .pop() || null;

function describe(kind, row) {
  if (kind === "applications") {
    const name = normalizeName(`${row.first_name || ""} ${row.last_name || ""}`);
    return {
      name: name || row.email || `Application ${row.id}`,
      email: row.email || "",
      createdAt: row.created_at,
    };
  }
  const data = entryData(row);
  const person = data.PersonalInformation || data;
  const name = normalizeName(
    `${person.FirstName || person.firstName || ""} ${person.LastName || person.lastName || ""}`
  );
  const email = data.ContactInformation?.Email || data.email || "";
  return {
    name: name || email || `Entry ${row.id}`,
    email,
    createdAt: data.ApplicationDate || data.applicationDate || null,
  };
}

// Loads records, their file links, and which records use each stored file.
async function loadSnapshot(client, host) {
  const [applications, documents, student, work, messages, feedbacks, ...buckets] =
    await Promise.all([
      fetchRows(client, "applications", "id,first_name,last_name,email,created_at"),
      fetchRows(client, "documents"),
      fetchRows(client, "student_visa", "id,data"),
      fetchRows(client, "work_visa", "id,data"),
      fetchRows(client, "messages", "id,application_id,created_at"),
      fetchRows(client, "feedbacks"),
      ...BUCKETS.map((bucket) => getBucketFiles(client, bucket)),
    ]);

  const files = new Map();
  buckets.filter(Boolean).forEach((bucket) => {
    bucket.files.forEach((file) =>
      files.set(`${bucket.name}/${file.path}`, { ...file, bucket: bucket.name })
    );
  });

  const owners = new Map();
  const own = (key, owner) => {
    if (!owners.has(key)) owners.set(key, new Set());
    owners.get(key).add(owner);
  };

  const links = new Map();
  const addLinks = (owner, found) => {
    if (!links.has(owner)) links.set(owner, []);
    found.forEach((link) => {
      links.get(owner).push(link);
      if (!link.deletedOn) own(link.key, owner);
    });
  };

  documents.forEach((doc) => {
    const found = fileLinks(doc.url, host).map((link) => ({
      ...link,
      label: doc.name || doc.category || doc.type || "Document",
      addedAt: doc.created_at,
    }));
    addLinks(`applications:${doc.application_id}`, found);
  });
  student.forEach((row) => addLinks(`student:${row.id}`, fileLinks(row.data, host)));
  work.forEach((row) => addLinks(`work:${row.id}`, fileLinks(row.data, host)));
  // Testimonials are kept, so their images must never be deleted.
  feedbacks.forEach((row) =>
    fileLinks(row, host).forEach((link) => own(link.key, `feedback:${row.id}`))
  );

  return {
    rows: { applications, student, work },
    documents,
    messages,
    feedbacks,
    files,
    owners,
    links,
  };
}

function recordFiles(snapshot, owner) {
  const byKey = new Map();
  for (const link of snapshot.links.get(owner) || []) {
    if (byKey.has(link.key)) continue;
    const file = snapshot.files.get(link.key);
    const others = [...(snapshot.owners.get(link.key) || [])].filter((o) => o !== owner);
    let status = "ok";
    if (link.deletedOn) status = "deleted";
    else if (!file) status = "missing";
    else if (others.length) status = "shared";

    byKey.set(link.key, {
      key: link.key,
      name: link.key.split("/").pop(),
      label: link.label,
      status,
      deletedOn: link.deletedOn || null,
      source: file?.source || null,
      size: file?.size || 0,
      type: file?.type || null,
      createdAt: file?.createdAt || link.addedAt || null,
      url: file?.url || null,
    });
  }
  return [...byKey.values()];
}

function summarizeRecord(snapshot, kind, row) {
  const owner = `${kind}:${row.id}`;
  const files = recordFiles(snapshot, owner);
  const stored = files.filter((file) => file.status === "ok" || file.status === "shared");
  const { name, email, createdAt } = describe(kind, row);
  const activity =
    kind === "applications"
      ? snapshot.messages
          .filter((m) => m.application_id === row.id)
          .map((m) => m.created_at)
      : [];

  // Some entries have no submission date; the first upload is the closest guess.
  const firstUpload = files
    .map((file) => file.createdAt)
    .filter(Boolean)
    .map((date) => new Date(date).toISOString())
    .sort()[0];
  const submitted = latest(createdAt);

  return {
    id: String(row.id),
    name,
    email,
    createdAt: submitted || firstUpload || null,
    createdIsEstimate: !submitted && Boolean(firstUpload),
    updatedAt: latest(createdAt, ...files.map((file) => file.createdAt), ...activity),
    fileCount: stored.length,
    deletableCount: files.filter((file) => file.status === "ok").length,
    deletedCount: files.filter((file) => file.status === "deleted").length,
    bytes: stored.reduce((total, file) => total + file.size, 0),
  };
}

export async function listRecords(client, host, kind) {
  const snapshot = await loadSnapshot(client, host);
  return snapshot.rows[kind].map((row) => summarizeRecord(snapshot, kind, row));
}

async function findRecord(client, host, kind, id) {
  const snapshot = await loadSnapshot(client, host);
  const row = snapshot.rows[kind].find((item) => String(item.id) === String(id));
  if (!row) throw new RecordError("Record not found.", 404);
  return { snapshot, row };
}

export async function getRecord(client, host, kind, id) {
  const { snapshot, row } = await findRecord(client, host, kind, id);
  const related = {};
  if (kind === "applications") {
    for (const table of APPLICATION_CHILDREN) {
      const { count, error } = await client
        .from(table)
        .select("id", { count: "exact", head: true })
        .eq("application_id", row.id);
      if (error) throw new Error(`${table}: ${error.message}`);
      related[table] = count;
    }
    related.feedbacks = snapshot.feedbacks.filter((f) => f.application_id === row.id).length;
  }
  return {
    ...summarizeRecord(snapshot, kind, row),
    files: recordFiles(snapshot, `${kind}:${row.id}`),
    related,
  };
}

// Removes files from storage. Returns the keys that were removed.
async function removeFromStorage(client, files) {
  const removed = [];

  // Files on R2. A leftover Supabase copy (from a migration) is cleaned up too.
  const onR2 = files.filter((file) => file.source === "r2");
  if (onR2.length) {
    try {
      await deleteR2Objects(onR2.map((file) => file.key));
      onR2.forEach((file) => removed.push(file.key));
    } catch (error) {
      console.error("R2 delete failed:", error.message);
      return removed;
    }
    for (const bucket of BUCKETS) {
      const paths = onR2
        .filter((file) => file.key.startsWith(`${bucket}/`))
        .map((file) => file.key.slice(bucket.length + 1));
      if (paths.length) await client.storage.from(bucket).remove(paths);
    }
  }
  files = files.filter((file) => file.source !== "r2");

  for (const bucket of BUCKETS) {
    const paths = files
      .filter((file) => file.key.startsWith(`${bucket}/`))
      .map((file) => file.key.slice(bucket.length + 1));
    for (let i = 0; i < paths.length; i += REMOVE_CHUNK) {
      const { data, error } = await client.storage
        .from(bucket)
        .remove(paths.slice(i, i + REMOVE_CHUNK));
      if (error) {
        console.error(`Storage delete failed in ${bucket}:`, error.message);
        return removed;
      }
      data.forEach((item) => removed.push(`${bucket}/${item.name}`));
    }
  }
  return removed;
}

// Replaces links to the given files with the "deleted" marker.
async function markDeleted(client, host, kind, snapshot, row, keys) {
  const replace = (text) => {
    const key = storageKey(text, host);
    return key && keys.has(key) ? deletedFileUrl(key) : text;
  };

  if (kind === "applications") {
    const docs = snapshot.documents.filter(
      (doc) => doc.application_id === row.id && keys.has(storageKey(doc.url, host))
    );
    for (const doc of docs) {
      const { error } = await client
        .from("documents")
        .update({ url: replace(doc.url) })
        .eq("id", doc.id);
      if (error) throw new Error(`documents: ${error.message}`);
    }
    return;
  }

  const { error } = await client
    .from(RECORD_KINDS[kind].table)
    .update({ data: mapStrings(row.data, replace) })
    .eq("id", row.id);
  if (error) throw new Error(`${RECORD_KINDS[kind].table}: ${error.message}`);
}

// Deletes files but keeps the record. keys: null means every deletable file.
export async function deleteRecordFiles(client, host, kind, id, keys) {
  const { snapshot, row } = await findRecord(client, host, kind, id);
  // Only files this record links to can be chosen. Shared files are protected.
  const targets = recordFiles(snapshot, `${kind}:${row.id}`).filter(
    (file) =>
      (file.status === "ok" || file.status === "missing") &&
      (keys ? keys.includes(file.key) : true)
  );
  if (!targets.length) throw new RecordError("There are no files to delete.");

  const removed = new Set(
    await removeFromStorage(client, targets.filter((file) => file.status === "ok"))
  );
  // Files that were already missing only need their link marked.
  const gone = targets.filter(
    (file) => file.status === "missing" || removed.has(file.key)
  );
  if (gone.length) {
    await markDeleted(client, host, kind, snapshot, row, new Set(gone.map((f) => f.key)));
  }

  return {
    deleted: gone.length,
    failed: targets.length - gone.length,
    bytes: gone.reduce((total, file) => total + file.size, 0),
  };
}

// Deletes the record and its files. Testimonials are kept.
export async function deleteRecord(client, host, kind, id, confirmName) {
  const { snapshot, row } = await findRecord(client, host, kind, id);
  const { name } = describe(kind, row);
  if (normalizeName(confirmName) !== normalizeName(name)) {
    throw new RecordError("The typed name does not match.");
  }

  const targets = recordFiles(snapshot, `${kind}:${row.id}`).filter(
    (file) => file.status === "ok"
  );
  const removed = await removeFromStorage(client, targets);
  if (removed.length !== targets.length) {
    throw new RecordError(
      "Some files could not be deleted, so the record was kept. Try again.",
      502
    );
  }

  if (kind === "applications") {
    // The database deletes testimonials with their application, so detach first.
    const { error: detachError } = await client
      .from("feedbacks")
      .update({ application_id: null })
      .eq("application_id", row.id);
    if (detachError) throw new Error(`feedbacks: ${detachError.message}`);

    for (const table of APPLICATION_CHILDREN) {
      const { error } = await client.from(table).delete().eq("application_id", row.id);
      if (error) throw new Error(`${table}: ${error.message}`);
    }
  }

  const { table } = RECORD_KINDS[kind];
  const { error } = await client.from(table).delete().eq("id", row.id);
  if (error) throw new Error(`${table}: ${error.message}`);

  return { name, deletedFiles: removed.length };
}
