// When an admin deletes a file but keeps the record, the stored link is replaced
// with this marker. It opens a "file deleted" page wherever the link is used.
// Safe to import from both server and client code.

const DELETED_PAGE = "/file-deleted";

export function deletedFileUrl(key, when = new Date()) {
  const query = new URLSearchParams({
    file: key,
    at: when.toISOString().slice(0, 10),
  });
  return `${DELETED_PAGE}?${query}`;
}

export function isDeletedFile(value) {
  return typeof value === "string" && value.startsWith(`${DELETED_PAGE}?`);
}

export function readDeletedFile(value) {
  const query = new URLSearchParams(value.slice(value.indexOf("?") + 1));
  return { key: query.get("file") || "", deletedOn: query.get("at") || "" };
}
