"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@iconify/react";
import { useAdminAuth } from "../../../hooks/useAdminAuth";
import { DeleteFilesDialog } from "./StorageDialogs";
import { formatBytes, formatDate } from "./storageFormat";

const STATUS = {
  deleted: { text: "This file was deleted", style: "bg-red-100 text-red-700" },
  missing: { text: "File missing", style: "bg-red-100 text-red-700" },
  shared: { text: "Used elsewhere, kept", style: "bg-appleGray-100 text-appleGray-700" },
};

// Missing files can be selected too, so their broken link gets marked.
const isSelectable = (file) => file.status === "ok" || file.status === "missing";

export default function StorageRecordFiles({ kind, id }) {
  const { admin } = useAdminAuth();
  const canDelete = admin?.role === "super_admin";
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [selected, setSelected] = useState([]);
  const [confirming, setConfirming] = useState(null);

  const fetchRecord = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/storage-records/${kind}/${encodeURIComponent(id)}`,
        { credentials: "include", cache: "no-store" }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Failed to load files");
      }
      setRecord(result.data);
      setSelected([]);
    } catch (err) {
      setError(err.message || "Failed to load files");
    } finally {
      setLoading(false);
    }
  }, [kind, id]);

  useEffect(() => {
    fetchRecord();
  }, [fetchRecord]);

  const files = record?.files ?? [];
  const selectable = files.filter(isSelectable);
  const allSelected = selectable.length > 0 && selected.length === selectable.length;
  const toggle = (key) =>
    setSelected((keys) =>
      keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]
    );
  const sizeOf = (keys) =>
    files.filter((f) => keys.includes(f.key)).reduce((total, f) => total + f.size, 0);

  return (
    <div className="min-h-full bg-gradient-to-br from-appleGray-50 via-white to-sky-50 p-6 sm:p-8">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <div>
          <Link
            href={`/admin/settings/storage/records/${kind}`}
            className="mb-2 inline-flex items-center gap-1 text-sm text-sky-600 hover:text-sky-700"
          >
            <Icon icon="material-symbols:arrow-back" />
            Back to list
          </Link>
          <h1 className="mb-1 break-all text-3xl font-bold text-appleGray-800">
            {record?.name ?? "Files"}
          </h1>
          {record && (
            <p className="text-appleGray-600">
              {record.email && `${record.email} · `}
              {record.fileCount} files · {formatBytes(record.bytes)}
            </p>
          )}
        </div>

        {error && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            {notice}
          </div>
        )}
        {loading && !record && (
          <div className="flex justify-center py-20">
            <Icon icon="mdi:loading" className="h-10 w-10 animate-spin text-sky-500" />
          </div>
        )}

        {record && (
          <section className="rounded-2xl border border-appleGray-200 bg-white p-5 shadow-soft">
            {canDelete && selectable.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!selected.length || loading}
                  onClick={() => setConfirming(selected)}
                  className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-40"
                >
                  Delete selected ({selected.length})
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setConfirming(selectable.map((f) => f.key))}
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40"
                >
                  Delete all files, keep data
                </button>
              </div>
            )}

            {files.length === 0 ? (
              <p className="py-8 text-center text-sm text-appleGray-500">
                This record has no files.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-appleGray-200 text-left text-xs uppercase tracking-wide text-appleGray-500">
                      {canDelete && (
                        <th className="w-8 py-2 pr-3">
                          <input
                            type="checkbox"
                            aria-label="Select all files"
                            checked={allSelected}
                            disabled={!selectable.length}
                            onChange={() =>
                              setSelected(allSelected ? [] : selectable.map((f) => f.key))
                            }
                          />
                        </th>
                      )}
                      <th className="py-2 pr-4 font-medium">File</th>
                      <th className="py-2 pr-4 text-right font-medium">Size</th>
                      <th className="py-2 pr-4 text-right font-medium">Uploaded</th>
                      {canDelete && <th className="py-2 text-right font-medium">Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {files.map((file) => (
                      <tr key={file.key} className="border-b border-appleGray-100">
                        {canDelete && (
                          <td className="py-3 pr-3">
                            {isSelectable(file) && (
                              <input
                                type="checkbox"
                                aria-label={`Select ${file.name}`}
                                checked={selected.includes(file.key)}
                                onChange={() => toggle(file.key)}
                              />
                            )}
                          </td>
                        )}
                        <td className="py-3 pr-4">
                          <p className="font-medium text-appleGray-900">{file.label}</p>
                          {file.url && file.status !== "deleted" ? (
                            <a
                              href={file.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="break-all text-sky-700 hover:underline"
                            >
                              {file.name}
                            </a>
                          ) : (
                            <span className="break-all text-appleGray-500">{file.name}</span>
                          )}
                          {STATUS[file.status] && (
                            <span
                              className={`ml-2 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[file.status].style}`}
                            >
                              {STATUS[file.status].text}
                              {file.deletedOn && ` on ${formatDate(file.deletedOn)}`}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-right">
                          {file.size ? formatBytes(file.size) : "—"}
                        </td>
                        <td className="py-3 pr-4 text-right">{formatDate(file.createdAt)}</td>
                        {canDelete && (
                          <td className="py-3 text-right">
                            {isSelectable(file) && (
                              <button
                                type="button"
                                onClick={() => setConfirming([file.key])}
                                className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-100"
                              >
                                Delete file
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>

      {confirming && (
        <DeleteFilesDialog
          kind={kind}
          record={record}
          keys={confirming}
          count={confirming.length}
          bytes={sizeOf(confirming)}
          onClose={() => setConfirming(null)}
          onDone={(result) => {
            setConfirming(null);
            setNotice(
              `Deleted ${result.deleted} files (${formatBytes(result.bytes)})${
                result.failed ? `, ${result.failed} failed` : ""
              }.`
            );
            fetchRecord();
          }}
        />
      )}
    </div>
  );
}
