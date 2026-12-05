"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Icon } from "@iconify/react";
import CompressImageModal from "./CompressImageModal";
import { formatBytes, formatDate } from "./storageFormat";
import SortSelects from "./SortSelects";

const KB = 1024;
const MB = 1024 * 1024;

const SIZE_FILTERS = [
  { value: "any", label: "Any size", min: 0, max: Infinity },
  { value: "tiny", label: "Under 500 KB", min: 0, max: 500 * KB },
  { value: "small", label: "500 KB – 1 MB", min: 500 * KB, max: MB },
  { value: "medium", label: "1 – 5 MB", min: MB, max: 5 * MB },
  { value: "large", label: "5 – 10 MB", min: 5 * MB, max: 10 * MB },
  { value: "huge", label: "10 MB and over", min: 10 * MB, max: Infinity },
];

const SORTS = {
  largest: { label: "Largest first", compare: (a, b) => b.size - a.size },
  smallest: { label: "Smallest first", compare: (a, b) => a.size - b.size },
  newest: {
    label: "Newest first",
    compare: (a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""),
  },
  oldest: {
    label: "Oldest first",
    compare: (a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""),
  },
  name: { label: "Name A to Z", compare: (a, b) => a.path.localeCompare(b.path) },
};

const group = (label, keys) => ({
  label,
  options: keys.map((key) => [key, SORTS[key].label]),
});
const SORT_GROUPS = [
  group("Sort by size", ["largest", "smallest"]),
  group("Sort by date", ["newest", "oldest"]),
  group("Sort by name", ["name"]),
];

const PAGE_SIZES = [25, 50, 100];
const COMPRESSIBLE = /\.(jpe?g|png|webp)$/i;

const SELECT_CLASS =
  "rounded-xl border border-appleGray-200 bg-white px-3 py-2 text-sm text-appleGray-800";
const PAGER_CLASS =
  "rounded-lg border border-appleGray-200 bg-white px-3 py-1.5 font-medium text-appleGray-700 hover:bg-appleGray-50 disabled:opacity-40";

// Gives a replaced file a new address so the browser does not show its old copy.
function withVersion(url, version) {
  if (!url || !version) return url;
  return `${url}${url.includes("?") ? "&" : "?"}v=${version}`;
}

export default function BucketFiles({ bucket, source = "supabase" }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [size, setSize] = useState("any");
  const [sort, setSort] = useState("largest");
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const [page, setPage] = useState(1);
  const [compressing, setCompressing] = useState(null);

  const fetchFiles = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/admin/storage-usage/${encodeURIComponent(bucket)}?source=${source}`,
        { credentials: "include", cache: "no-store" }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Failed to load files");
      }
      setData(result.data);
    } catch (err) {
      setError(err.message || "Failed to load files");
    } finally {
      setLoading(false);
    }
  }, [bucket, source]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  const files = useMemo(() => data?.files ?? [], [data]);
  const types = useMemo(
    () => [...new Set(files.map((file) => file.type))].sort(),
    [files]
  );

  const filtered = useMemo(() => {
    const range = SIZE_FILTERS.find((option) => option.value === size);
    const query = search.trim().toLowerCase();
    return files
      .filter(
        (file) =>
          (type === "all" || file.type === type) &&
          file.size >= range.min &&
          file.size < range.max &&
          file.path.toLowerCase().includes(query)
      )
      .sort(SORTS[sort].compare);
  }, [files, search, type, size, sort]);

  const filteredBytes = filtered.reduce((total, file) => total + file.size, 0);
  const pageCount = Math.max(Math.ceil(filtered.length / pageSize), 1);
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * pageSize;
  const visible = filtered.slice(start, start + pageSize);

  // Changing a filter returns to the first page.
  const filterBy = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  const handleReplaced = (newSize) => {
    const { path, size: oldSize } = compressing;
    setData((current) => ({
      ...current,
      files: current.files.map((file) =>
        file.path === path ? { ...file, size: newSize, version: Date.now() } : file
      ),
    }));
    setCompressing(null);
    setNotice(
      `Replaced ${path}: ${formatBytes(oldSize)} → ${formatBytes(newSize)}. Public links may show the old copy for a while.`
    );
  };

  return (
    <div className="min-h-full bg-gradient-to-br from-appleGray-50 via-white to-sky-50 p-6 sm:p-8">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link
              href={`/admin/settings/storage?source=${source}`}
              className="mb-2 inline-flex items-center gap-1 text-sm text-sky-600 hover:text-sky-700"
            >
              <Icon icon="material-symbols:arrow-back" />
              Storage usage
            </Link>
            <h1 className="mb-1 break-all text-3xl font-bold text-appleGray-800">
              {bucket}
            </h1>
            <p className="text-appleGray-600">
              {data
                ? `${data.public ? "Public" : "Private"} bucket · ${files.length.toLocaleString()} files`
                : "All files in this bucket"}
              {" · "}
              {source === "r2" ? "Cloudflare R2" : "Supabase"}
            </p>
          </div>
          <button
            type="button"
            onClick={fetchFiles}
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

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="break-all rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
          >
            {notice}
          </div>
        )}

        {loading && !data && (
          <div className="flex flex-col items-center gap-3 py-20">
            <Icon icon="mdi:loading" className="h-10 w-10 animate-spin text-sky-500" />
            <p className="text-sm text-appleGray-600">Loading files...</p>
          </div>
        )}

        {data && (
          <section className="rounded-2xl border border-appleGray-200 bg-white p-5 shadow-soft">
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="search"
                value={search}
                onChange={filterBy(setSearch)}
                placeholder="Search file name"
                aria-label="Search file name"
                className={SELECT_CLASS}
              />
              <select
                value={type}
                onChange={filterBy(setType)}
                aria-label="File type"
                className={SELECT_CLASS}
              >
                <option value="all">All types</option>
                {types.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={size}
                onChange={filterBy(setSize)}
                aria-label="File size"
                className={SELECT_CLASS}
              >
                {SIZE_FILTERS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <SortSelects
                groups={SORT_GROUPS}
                value={sort}
                fallback="largest"
                onChange={(value) => {
                  setSort(value);
                  setPage(1);
                }}
              />
            </div>

            <p className="mb-3 text-sm text-appleGray-500">
              {filtered.length.toLocaleString()} matching file
              {filtered.length === 1 ? "" : "s"} · {formatBytes(filteredBytes)}
            </p>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-sm">
                <thead>
                  <tr className="border-b border-appleGray-200 text-left text-xs uppercase tracking-wide text-appleGray-500">
                    <th className="py-2 pr-4 font-medium">File</th>
                    <th className="py-2 pr-4 font-medium">Type</th>
                    <th className="py-2 pr-4 text-right font-medium">Size</th>
                    <th className="py-2 pr-4 text-right font-medium">Uploaded</th>
                    <th className="py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((file) => (
                    <tr key={file.path} className="border-b border-appleGray-100">
                      <td className="break-all py-3 pr-4">
                        {file.url ? (
                          <a
                            href={withVersion(file.url, file.version)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sky-700 hover:underline"
                            title="Open file in a new tab"
                          >
                            {file.path}
                          </a>
                        ) : (
                          <span className="text-appleGray-800">{file.path}</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-appleGray-600">{file.type}</td>
                      <td className="whitespace-nowrap py-3 pr-4 text-right">
                        {formatBytes(file.size)}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {formatDate(file.createdAt)}
                      </td>
                      <td className="py-3 text-right">
                        {COMPRESSIBLE.test(file.path) && (
                          <button
                            type="button"
                            onClick={() => setCompressing(file)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 font-semibold text-sky-700 hover:bg-sky-100"
                          >
                            <Icon icon="material-symbols:compress" />
                            Compress
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filtered.length === 0 && (
              <p className="py-8 text-center text-sm text-appleGray-500">
                No files match these filters.
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-appleGray-600">
              <label className="flex items-center gap-2">
                Rows per page
                <select
                  value={pageSize}
                  onChange={filterBy((value) => setPageSize(Number(value)))}
                  className={`${SELECT_CLASS} !w-20`}
                >
                  {PAGE_SIZES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
              <span>
                {filtered.length ? start + 1 : 0}–{start + visible.length} of{" "}
                {filtered.length.toLocaleString()}
              </span>
              <nav className="flex items-center gap-2" aria-label="Pagination">
                <button
                  type="button"
                  onClick={() => setPage(1)}
                  disabled={currentPage === 1}
                  className={PAGER_CLASS}
                >
                  First
                </button>
                <button
                  type="button"
                  onClick={() => setPage(currentPage - 1)}
                  disabled={currentPage === 1}
                  className={PAGER_CLASS}
                >
                  Previous
                </button>
                <span className="px-1">
                  Page {currentPage} of {pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setPage(currentPage + 1)}
                  disabled={currentPage === pageCount}
                  className={PAGER_CLASS}
                >
                  Next
                </button>
                <button
                  type="button"
                  onClick={() => setPage(pageCount)}
                  disabled={currentPage === pageCount}
                  className={PAGER_CLASS}
                >
                  Last
                </button>
              </nav>
            </div>
          </section>
        )}
      </div>

      {compressing && (
        <CompressImageModal
          bucket={bucket}
          file={{
            ...compressing,
            url: withVersion(compressing.url, compressing.version),
          }}
          onClose={() => setCompressing(null)}
          onReplaced={handleReplaced}
        />
      )}
    </div>
  );
}
