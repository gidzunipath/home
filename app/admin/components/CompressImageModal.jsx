"use client";

import { useState } from "react";
import { Icon } from "@iconify/react";
import { formatBytes } from "./storageFormat";

const QUALITY_OPTIONS = [
  { value: "high", label: "High quality (smaller saving)" },
  { value: "medium", label: "Balanced" },
  { value: "low", label: "Smallest file (lower quality)" },
];

export default function CompressImageModal({ bucket, file, onClose, onReplaced }) {
  const [quality, setQuality] = useState("medium");
  const [resize, setResize] = useState(false);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const send = async (replace) => {
    setBusy(replace ? "replace" : "preview");
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/storage-usage/${encodeURIComponent(bucket)}/compress`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            path: file.path,
            quality,
            resize,
            replace,
            expectedSize: preview?.originalSize,
            source: file.source,
          }),
        }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Compression failed.");
      }
      if (replace) onReplaced(result.data.newSize);
      else setPreview(result.data);
    } catch (err) {
      setError(err.message || "Compression failed.");
    } finally {
      setBusy(null);
    }
  };

  // A preview only applies to the settings it was made with.
  const changeSetting = (apply) => {
    apply();
    setPreview(null);
    setError(null);
  };

  const saving = preview
    ? Math.round((1 - preview.newSize / preview.originalSize) * 100)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
        disabled={busy === "replace"}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="compress-title"
        className="relative z-10 max-h-full w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-large"
      >
        <h2 id="compress-title" className="text-xl font-bold text-appleGray-900">
          Compress image
        </h2>
        <p className="mt-1 break-all text-sm text-appleGray-600">
          {file.path} · {formatBytes(file.size)}
        </p>

        <label className="mt-5 block text-sm font-medium text-appleGray-700">
          Quality
          <select
            value={quality}
            onChange={(e) => changeSetting(() => setQuality(e.target.value))}
            disabled={Boolean(busy)}
            className="mt-1 w-full rounded-xl border border-appleGray-200 bg-white px-3 py-2 text-sm"
          >
            {QUALITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="mt-3 flex items-center gap-2 text-sm text-appleGray-700">
          <input
            type="checkbox"
            checked={resize}
            onChange={(e) => changeSetting(() => setResize(e.target.checked))}
            disabled={Boolean(busy)}
          />
          Also shrink large images to 2560 px on the longest side
        </label>

        {preview && (
          <div className="mt-5 rounded-2xl border border-appleGray-200 bg-appleGray-50 p-4">
            <p className="text-sm font-semibold text-appleGray-900">
              {formatBytes(preview.originalSize)} → {formatBytes(preview.newSize)}
              {saving > 0 && ` (${saving}% smaller)`}
            </p>
            <p className="text-xs text-appleGray-500">
              {preview.width} × {preview.height} px
            </p>
            {preview.preview ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preview.preview}
                  alt="Compressed preview"
                  className="mt-3 max-h-64 w-full rounded-lg object-contain"
                />
              </>
            ) : (
              <p className="mt-2 text-xs text-appleGray-500">
                The result is too large to preview here.
              </p>
            )}
            {file.url && (
              <a
                href={file.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-block text-sm text-sky-700 hover:underline"
              >
                Open the original to compare or save a copy
              </a>
            )}
            <p
              className={`mt-3 text-sm ${
                preview.worthReplacing ? "text-amber-700" : "text-appleGray-600"
              }`}
            >
              {preview.worthReplacing
                ? "Replacing overwrites the original. This cannot be undone."
                : "Saving is under 10%, so the original is best kept."}
            </p>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={busy === "replace"}
            className="rounded-xl border border-appleGray-200 bg-white px-4 py-2.5 text-sm font-semibold text-appleGray-700 hover:bg-appleGray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => send(Boolean(preview))}
            disabled={Boolean(busy) || (preview && !preview.worthReplacing)}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${
              preview ? "bg-amber-600 hover:bg-amber-700" : "bg-sky-500 hover:bg-sky-600"
            }`}
          >
            {busy && <Icon icon="mdi:loading" className="h-4 w-4 animate-spin" />}
            {busy === "preview" && "Compressing..."}
            {busy === "replace" && "Replacing..."}
            {!busy && (preview ? "Replace original" : "Preview")}
          </button>
        </div>
      </div>
    </div>
  );
}
