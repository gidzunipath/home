"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@iconify/react";
import { useAdminAuth } from "../../../hooks/useAdminAuth";
import { DeleteFilesDialog, DeleteRecordDialog } from "./StorageDialogs";
import Pagination from "./storagePagination";
import { formatBytes, formatDate } from "./storageFormat";
import SortSelects from "./SortSelects";

const TABS = [
  { kind: "applications", label: "Applications" },
  { kind: "student", label: "Student entries" },
  { kind: "work", label: "Work entries" },
];
const SINGULAR = {
  applications: "Application",
  student: "Student entry",
  work: "Work entry",
};

// Records without a date always sort last.
const byDate = (field, direction) => (a, b) => {
  if (!a[field] || !b[field]) return Boolean(b[field]) - Boolean(a[field]);
  return direction * a[field].localeCompare(b[field]);
};

const SORTS = {
  recent: { label: "Recently updated", compare: byDate("updatedAt", -1) },
  old: { label: "Oldest updated", compare: byDate("updatedAt", 1) },
  newest: { label: "Newest created", compare: byDate("createdAt", -1) },
  earliest: { label: "Oldest created", compare: byDate("createdAt", 1) },
  largest: { label: "Most storage used", compare: (a, b) => b.bytes - a.bytes },
  smallest: { label: "Least storage used", compare: (a, b) => a.bytes - b.bytes },
  name: { label: "Name A to Z", compare: (a, b) => a.name.localeCompare(b.name) },
};

const group = (label, keys) => ({
  label,
  options: keys.map((key) => [key, SORTS[key].label]),
});
const SORT_GROUPS = [
  group("Created date", ["newest", "earliest"]),
  group("Updated date", ["recent", "old"]),
  group("Storage used", ["largest", "smallest"]),
  group("Name", ["name"]),
];

const FIELD = "rounded-xl border border-appleGray-200 bg-white px-3 py-2 text-sm text-appleGray-800";
const ACTION =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 font-semibold disabled:opacity-40";

export default function StorageRecords({ kind }) {
  const { admin } = useAdminAuth();
  const canDelete = admin?.role === "super_admin";
  const [records, setRecords] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [dialog, setDialog] = useState(null);

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/storage-records/${kind}`, {
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Failed to load records");
      }
      setRecords(result.data);
    } catch (err) {
      setError(err.message || "Failed to load records");
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const query = search.trim().toLowerCase();
  const filtered = (records ?? [])
    .filter((r) => `${r.name} ${r.email}`.toLowerCase().includes(query))
    .sort(SORTS[sort].compare);
  const currentPage = Math.min(page, Math.max(Math.ceil(filtered.length / pageSize), 1));
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const totalBytes = filtered.reduce((total, r) => total + r.bytes, 0);

  const finish = (message) => {
    setDialog(null);
    setNotice(message);
    fetchRecords();
  };

  return (
    <div className="min-h-full bg-gradient-to-br from-appleGray-50 via-white to-sky-50 p-6 sm:p-8">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link
              href="/admin/settings/storage"
              className="mb-2 inline-flex items-center gap-1 text-sm text-sky-600 hover:text-sky-700"
            >
              <Icon icon="material-symbols:arrow-back" />
              Storage usage
            </Link>
            <h1 className="mb-1 text-3xl font-bold text-appleGray-800">
              {kind === "applications" ? "Storage by application" : "Storage by entry"}
            </h1>
            <p className="text-appleGray-600">
              {canDelete
                ? "See what each record uses and free up space"
                : "Only super admins can delete"}
            </p>
          </div>
          <button
            type="button"
            onClick={fetchRecords}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:cursor-wait disabled:opacity-60"
          >
            <Icon
              icon="material-symbols:refresh"
              className={`text-lg ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>

        <nav className="flex flex-wrap gap-3" aria-label="Record type">
          {TABS.map((tab) => (
            <Link
              key={tab.kind}
              href={`/admin/settings/storage/records/${tab.kind}`}
              aria-current={tab.kind === kind ? "page" : undefined}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${
                tab.kind === kind
                  ? "bg-sky-500 text-white"
                  : "bg-appleGray-100 text-appleGray-700 hover:bg-appleGray-200"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>

        {error && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="break-all rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            {notice}
          </div>
        )}

        {loading && !records && (
          <div className="flex flex-col items-center gap-3 py-20">
            <Icon icon="mdi:loading" className="h-10 w-10 animate-spin text-sky-500" />
            <p className="text-sm text-appleGray-600">Calculating storage...</p>
          </div>
        )}

        {records && (
          <section className="rounded-2xl border border-appleGray-200 bg-white p-5 shadow-soft">
            <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name or email"
                aria-label="Search name or email"
                className={FIELD}
              />
              <SortSelects
                groups={SORT_GROUPS}
                value={sort}
                fallback="recent"
                onChange={(value) => {
                  setSort(value);
                  setPage(1);
                }}
              />
            </div>
            <p className="mb-3 text-sm text-appleGray-500">
              {filtered.length.toLocaleString()} records · {formatBytes(totalBytes)}
            </p>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[660px] text-sm">
                <thead>
                  <tr className="border-b border-appleGray-200 text-left text-xs uppercase tracking-wide text-appleGray-500">
                    <th className="py-2 pr-4 font-medium">Name</th>
                    <th className="py-2 pr-4 font-medium">Created at</th>
                    <th className="py-2 pr-4 font-medium">Last updated</th>
                    <th className="py-2 pr-4 text-right font-medium">Files</th>
                    <th className="py-2 pr-4 text-right font-medium">Storage used</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((record) => (
                    <tr key={record.id} className="border-b border-appleGray-100">
                      <td className="py-3 pr-4">
                        <p className="break-all font-semibold text-appleGray-900">{record.name}</p>
                        <p className="break-all text-xs text-appleGray-500">{record.email}</p>
                      </td>
                      <td className="py-3 pr-4">
                        {record.createdAt ? formatDate(record.createdAt) : "Unknown"}
                        {record.createdIsEstimate && (
                          <p className="text-xs text-appleGray-500">From first upload</p>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {record.updatedAt ? formatDate(record.updatedAt) : "Unknown"}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {record.fileCount}
                        {record.deletedCount > 0 && (
                          <p className="text-xs text-red-600">{record.deletedCount} deleted</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-right">
                        {formatBytes(record.bytes)}
                      </td>
                      <td className="py-3">
                        <div className="flex flex-col items-end gap-2 xl:flex-row xl:justify-end">
                          <Link
                            href={`/admin/settings/storage/records/${kind}/${record.id}`}
                            className={`${ACTION} border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100`}
                          >
                            View files
                          </Link>
                          {canDelete && (
                            <>
                              <button
                                type="button"
                                disabled={!record.deletableCount}
                                onClick={() => setDialog({ type: "files", record })}
                                className={`${ACTION} border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100`}
                              >
                                Delete files
                              </button>
                              <button
                                type="button"
                                onClick={() => setDialog({ type: "record", record })}
                                className={`${ACTION} border-red-200 bg-red-50 text-red-700 hover:bg-red-100`}
                              >
                                <Icon icon="material-symbols:delete-outline" />
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filtered.length === 0 && (
              <p className="py-8 text-center text-sm text-appleGray-500">No records found.</p>
            )}
            <Pagination
              total={filtered.length}
              page={currentPage}
              pageSize={pageSize}
              onPage={setPage}
              onPageSize={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </section>
        )}
      </div>

      {dialog?.type === "files" && (
        <DeleteFilesDialog
          kind={kind}
          record={dialog.record}
          keys={null}
          count={dialog.record.deletableCount}
          onClose={() => setDialog(null)}
          onDone={(result) =>
            finish(
              `${dialog.record.name}: deleted ${result.deleted} files (${formatBytes(result.bytes)})${
                result.failed ? `, ${result.failed} failed` : ""
              }.`
            )
          }
        />
      )}
      {dialog?.type === "record" && (
        <DeleteRecordDialog
          kind={kind}
          label={SINGULAR[kind]}
          record={dialog.record}
          onClose={() => setDialog(null)}
          onDone={(result) =>
            finish(`Deleted ${result.name} and ${result.deletedFiles} files.`)
          }
        />
      )}
    </div>
  );
}
