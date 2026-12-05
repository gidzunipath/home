"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Icon } from "@iconify/react";
import { formatBytes, formatDate } from "./storageFormat";
import { formatDateTime } from "../../../lib/formatDate";

const ALL = "__all__";

function formatMonth(month) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}

function percent(part, whole) {
  return whole ? (part / whole) * 100 : 0;
}

function Card({ title, note, children }) {
  return (
    <section className="rounded-2xl border border-appleGray-200 bg-white p-5 shadow-soft">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold text-appleGray-900">{title}</h2>
        {note && <p className="text-xs text-appleGray-500">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-2xl border border-appleGray-200 bg-white p-5 shadow-soft">
      <p className="text-xs font-medium uppercase tracking-wide text-appleGray-500">
        {label}
      </p>
      <p className="mt-2 text-2xl font-bold text-appleGray-900">{value}</p>
    </div>
  );
}

function VisibilityBadge({ isPublic }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        isPublic ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
      }`}
    >
      {isPublic ? "Public" : "Private"}
    </span>
  );
}

function Bar({ value }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-appleGray-100">
      <div
        className="h-full rounded-full bg-sky-500"
        style={{ width: `${Math.min(value, 100)}%` }}
      />
    </div>
  );
}

function Breakdown({ rows, total }) {
  if (!rows.length) {
    return <p className="text-sm text-appleGray-500">No files.</p>;
  }
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.name}>
          <div className="mb-1 flex justify-between gap-4 text-sm">
            <span className="min-w-0 break-all text-appleGray-800">{row.name}</span>
            <span className="shrink-0 text-appleGray-500">
              {formatBytes(row.bytes)} · {row.files} file{row.files === 1 ? "" : "s"}
            </span>
          </div>
          <Bar value={percent(row.bytes, total)} />
        </li>
      ))}
    </ul>
  );
}

function MonthlyChart({ months }) {
  const max = Math.max(...months.map((m) => m.bytes), 1);
  return (
    <div className="flex h-44 items-end gap-2">
      {months.map((m) => (
        <div
          key={m.month}
          className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
          title={`${formatMonth(m.month)}: ${formatBytes(m.bytes)}, ${m.files} files`}
        >
          <div
            className="w-full rounded-t-md bg-sky-500"
            style={{
              height: m.bytes ? `${Math.max(percent(m.bytes, max) * 0.8, 2)}%` : 0,
            }}
          />
          <span className="w-full truncate text-center text-[10px] text-appleGray-500">
            {formatMonth(m.month)}
          </span>
        </div>
      ))}
    </div>
  );
}

const SOURCES = [
  { value: "supabase", label: "Supabase", icon: "simple-icons:supabase" },
  { value: "r2", label: "Cloudflare R2", icon: "simple-icons:cloudflare" },
];

export default function StorageUsage() {
  const searchParams = useSearchParams();
  const [source, setSource] = useState(
    searchParams.get("source") === "r2" ? "r2" : "supabase"
  );
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // Ignores a slow response that arrives after the tab was switched.
  const latest = useRef(0);

  const fetchUsage = useCallback(async () => {
    const id = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/storage-usage?source=${source}`, {
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Failed to load storage usage");
      }
      if (id === latest.current) setData(result.data);
    } catch (err) {
      if (id === latest.current) {
        setError(err.message || "Failed to load storage usage");
      }
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [source]);

  useEffect(() => {
    fetchUsage();
  }, [fetchUsage]);

  const switchSource = (value) => {
    if (value === source) return;
    setData(null);
    setSource(value);
    window.history.replaceState(null, "", `?source=${value}`);
  };

  const sourceLabel = SOURCES.find((item) => item.value === source).label;

  const scope = data?.total;
  const failed = data?.buckets.filter((b) => b.error) ?? [];

  return (
    <div className="min-h-full bg-gradient-to-br from-appleGray-50 via-white to-sky-50 p-6 sm:p-8">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link
              href="/admin/settings"
              className="mb-2 inline-flex items-center gap-1 text-sm text-sky-600 hover:text-sky-700"
            >
              <Icon icon="material-symbols:arrow-back" />
              Settings
            </Link>
            <h1 className="mb-1 text-3xl font-bold text-appleGray-800">
              Storage usage
            </h1>
            <p className="text-appleGray-600">
              {data
                ? `${sourceLabel} as of ${formatDateTime(data.generatedAt)}`
                : sourceLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={fetchUsage}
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

        <div
          role="tablist"
          aria-label="Storage provider"
          className="inline-flex rounded-xl border border-appleGray-200 bg-white p-1 shadow-soft"
        >
          {SOURCES.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={source === item.value}
              onClick={() => switchSource(item.value)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                source === item.value
                  ? "bg-sky-500 text-white"
                  : "text-appleGray-600 hover:bg-appleGray-50"
              }`}
            >
              <Icon icon={item.icon} className="text-base" aria-hidden />
              {item.label}
            </button>
          ))}
        </div>

        {source === "r2" && data && !data.r2?.enabled && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
          >
            R2 is not configured on this server. Set the R2_* environment variables.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {failed.length > 0 && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
          >
            Totals are incomplete. Could not read: {failed.map((b) => b.name).join(", ")}.
          </div>
        )}

        {loading && !data && (
          <div className="flex flex-col items-center gap-3 py-20">
            <Icon icon="mdi:loading" className="h-10 w-10 animate-spin text-sky-500" />
            <p className="text-sm text-appleGray-600">
              Scanning storage. This can take a little while.
            </p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {[
            ["applications", "View by applications", "material-symbols:assignment-ind-outline"],
            ["student", "View by entries", "lsicon:view-outline"],
          ].map(([kind, label, icon]) => (
            <Link
              key={kind}
              href={`/admin/settings/storage/records/${kind}`}
              className="flex items-center gap-3 rounded-2xl border border-appleGray-200 bg-white p-5 font-semibold text-appleGray-900 shadow-soft hover:border-sky-300 hover:shadow-medium"
            >
              <Icon icon={icon} className="text-2xl text-sky-600" />
              {label}
            </Link>
          ))}
        </div>

        {data && (
          <>
            {data.limitBytes && (
              <Card
                title="Plan limit"
                note={`${formatBytes(data.total.bytes)} of ${formatBytes(data.limitBytes)} (${percent(data.total.bytes, data.limitBytes).toFixed(1)}%)`}
              >
                <Bar value={percent(data.total.bytes, data.limitBytes)} />
              </Card>
            )}

            <Card title="Buckets" note="Open a bucket to see all of its files">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-appleGray-200 text-left text-xs uppercase tracking-wide text-appleGray-500">
                      <th className="py-2 pr-4 font-medium">Bucket</th>
                      <th className="py-2 pr-4 font-medium">Access</th>
                      <th className="py-2 pr-4 text-right font-medium">Files</th>
                      <th className="py-2 pr-4 text-right font-medium">Size</th>
                      <th className="w-1/4 py-2 pr-4 font-medium">Share</th>
                      <th className="py-2 text-right font-medium">Last upload</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[{ name: ALL, ...data.total }, ...data.buckets].map((row) => {
                      const isAll = row.name === ALL;
                      const share = percent(row.bytes, data.total.bytes);
                      return (
                        <tr
                          key={row.name}
                          className="border-b border-appleGray-100 hover:bg-appleGray-50"
                        >
                          <td className="py-3 pr-4 font-semibold">
                            {isAll ? (
                              <span className="text-appleGray-900">All buckets</span>
                            ) : (
                              <Link
                                href={`/admin/settings/storage/${encodeURIComponent(row.name)}?source=${source}`}
                                className="text-sky-700 hover:underline"
                              >
                                {row.name}
                              </Link>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            {!isAll && <VisibilityBadge isPublic={row.public} />}
                          </td>
                          <td className="py-3 pr-4 text-right">
                            {row.error ? "—" : row.files.toLocaleString()}
                          </td>
                          <td className="py-3 pr-4 text-right">
                            {row.error ? "Unavailable" : formatBytes(row.bytes)}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2">
                              <Bar value={share} />
                              <span className="w-12 shrink-0 text-right text-xs text-appleGray-500">
                                {share.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3 text-right">{formatDate(row.lastUpload)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat label="Total size" value={formatBytes(scope.bytes)} />
              <Stat label="Files" value={scope.files.toLocaleString()} />
              <Stat label="Average file" value={formatBytes(scope.averageBytes)} />
              <Stat label="Last upload" value={formatDate(scope.lastUpload)} />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="By file type">
                <Breakdown rows={scope.types} total={scope.bytes} />
              </Card>
              <Card
                title="Largest folders"
                note={
                  scope.folderCount > scope.folders.length
                    ? `Top ${scope.folders.length} of ${scope.folderCount}`
                    : null
                }
              >
                <Breakdown rows={scope.folders} total={scope.bytes} />
              </Card>
            </div>

            <Card
              title="Uploads in the last 12 months"
              note="Size of files that still exist, by upload month"
            >
              <MonthlyChart months={scope.monthly} />
            </Card>

            <Card title="Largest files" note={`Top ${scope.largest.length}`}>
              {scope.largest.length === 0 ? (
                <p className="text-sm text-appleGray-500">No files.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-appleGray-200 text-left text-xs uppercase tracking-wide text-appleGray-500">
                        <th className="py-2 pr-4 font-medium">File</th>
                        <th className="py-2 pr-4 font-medium">Bucket</th>
                        <th className="py-2 pr-4 text-right font-medium">Size</th>
                        <th className="py-2 text-right font-medium">Uploaded</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scope.largest.map((file) => (
                        <tr
                          key={`${file.bucket}/${file.path}`}
                          className="border-b border-appleGray-100"
                        >
                          <td className="break-all py-2 pr-4 text-appleGray-800">
                            {file.url ? (
                              <a
                                href={file.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-start gap-1.5 text-sky-700 hover:underline"
                                title="Open file in a new tab"
                              >
                                <span>{file.path}</span>
                                <Icon
                                  icon="material-symbols:open-in-new"
                                  className="mt-0.5 shrink-0 text-base"
                                  aria-hidden
                                />
                              </a>
                            ) : (
                              <>
                                {file.path}
                                {file.missing && (
                                  <span className="ml-2 whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                                    File missing
                                  </span>
                                )}
                              </>
                            )}
                          </td>
                          <td className="py-2 pr-4 text-appleGray-600">{file.bucket}</td>
                          <td className="whitespace-nowrap py-2 pr-4 text-right">
                            {formatBytes(file.size)}
                          </td>
                          <td className="py-2 text-right">{formatDate(file.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
