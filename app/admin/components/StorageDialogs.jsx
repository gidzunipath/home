"use client";

import { useState } from "react";
import { Icon } from "@iconify/react";
import { formatBytes } from "./storageFormat";

function Dialog({ title, busy, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
        disabled={busy}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative z-10 max-h-full w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-large"
      >
        <h2 className="mb-3 text-xl font-bold text-appleGray-900">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function Buttons({ busy, onClose, onConfirm, confirmLabel, disabled }) {
  return (
    <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <button
        type="button"
        onClick={onClose}
        disabled={busy}
        className="rounded-xl border border-appleGray-200 bg-white px-4 py-2.5 text-sm font-semibold text-appleGray-700 hover:bg-appleGray-50 disabled:opacity-50"
      >
        Cancel
      </button>
      <button
        type={onConfirm ? "button" : "submit"}
        onClick={onConfirm}
        disabled={busy || disabled}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
      >
        {busy && <Icon icon="mdi:loading" className="h-4 w-4 animate-spin" />}
        {busy ? "Deleting..." : confirmLabel}
      </button>
    </div>
  );
}

async function sendDelete(url, body) {
  const response = await fetch(url, {
    method: "DELETE",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.error || "Delete failed.");
  }
  return result.data;
}

function useDelete(onDone) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async (url, body) => {
    setBusy(true);
    setError(null);
    try {
      onDone(await sendDelete(url, body));
    } catch (err) {
      setError(err.message || "Delete failed.");
      setBusy(false);
    }
  };

  return { busy, error, run };
}

function ErrorText({ error }) {
  return error ? (
    <p role="alert" className="mt-4 text-sm text-red-600">
      {error}
    </p>
  ) : null;
}

// Deletes files and keeps the record. keys: null means all of its files.
export function DeleteFilesDialog({ kind, record, keys, count, bytes, onClose, onDone }) {
  const { busy, error, run } = useDelete(onDone);

  return (
    <Dialog title="Delete files and keep data?" busy={busy} onClose={onClose}>
      <p className="text-sm text-appleGray-700">
        <strong className="break-all">{record.name}</strong>: {count} file
        {count === 1 ? "" : "s"}
        {bytes != null && ` (${formatBytes(bytes)})`} will be deleted.
      </p>
      <p className="mt-2 text-sm text-appleGray-600">
        The record and its details stay. Each deleted file will show
        &ldquo;This file was deleted&rdquo;.
      </p>
      <p className="mt-3 text-sm font-semibold text-red-600">This can&apos;t be undone.</p>
      <ErrorText error={error} />
      <Buttons
        busy={busy}
        onClose={onClose}
        confirmLabel="Delete files"
        onConfirm={() =>
          run(
            `/api/admin/storage-records/${kind}/${record.id}/files`,
            keys ? { keys } : { all: true }
          )
        }
      />
    </Dialog>
  );
}

const normalize = (text) => text.replace(/\s+/g, " ").trim();
const block = (event) => event.preventDefault();

const RELATED_LABELS = {
  documents: "document records",
  universities: "university records",
  options: "application options",
  messages: "messages",
};

// Two steps: a warning, then the name typed by hand.
export function DeleteRecordDialog({ kind, label, record, onClose, onDone }) {
  const { busy, error, run } = useDelete(onDone);
  const [step, setStep] = useState(1);
  const [typed, setTyped] = useState("");
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const url = `/api/admin/storage-records/${kind}/${record.id}`;
  const matches = normalize(typed) === normalize(record.name);

  // Loads related counts before asking for the name.
  const continueToName = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch(url, { credentials: "include", cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error);
      setDetails(result.data);
      setStep(2);
    } catch (err) {
      setLoadError(err.message || "Could not load this record.");
    } finally {
      setLoading(false);
    }
  };

  // Accepts typing only: a change may add one character at most.
  const handleType = (event) => {
    const next = event.target.value;
    if (next.length - typed.length <= 1) setTyped(next);
  };

  const title = `Delete ${label.toLowerCase()}?`;

  if (step === 1) {
    return (
      <Dialog title={title} busy={loading} onClose={onClose}>
        <p className="text-sm text-appleGray-700">
          <strong className="break-all">{record.name}</strong> and {record.fileCount} file
          {record.fileCount === 1 ? "" : "s"} ({formatBytes(record.bytes)}) will be
          permanently deleted.
        </p>
        <p className="mt-3 text-sm font-semibold text-red-600">This can&apos;t be undone.</p>
        <ErrorText error={loadError} />
        <Buttons
          busy={false}
          disabled={loading}
          onClose={onClose}
          onConfirm={continueToName}
          confirmLabel={loading ? "Checking..." : "Delete"}
        />
      </Dialog>
    );
  }

  const related = Object.entries(RELATED_LABELS).filter(([key]) => details.related[key]);

  return (
    <Dialog title="Type the name to confirm" busy={busy} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (matches && !busy) run(url, { confirmName: typed });
        }}
      >
        {related.length > 0 && (
          <p className="mb-2 text-sm text-appleGray-600">
            Also deleted:{" "}
            {related.map(([key, text]) => `${details.related[key]} ${text}`).join(", ")}.
          </p>
        )}
        {details.related.feedbacks > 0 && (
          <p className="mb-2 text-sm text-emerald-700">
            Kept: {details.related.feedbacks} feedback / testimonial.
          </p>
        )}
        <p className="text-sm text-appleGray-700">
          Type{" "}
          <strong
            className="select-none break-all"
            onCopy={block}
            onContextMenu={block}
          >
            {record.name}
          </strong>{" "}
          exactly.
        </p>
        <input
          type="text"
          value={typed}
          onChange={handleType}
          onPaste={block}
          onDrop={block}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus
          disabled={busy}
          aria-label="Type the name to confirm deletion"
          className="mt-3 w-full rounded-xl border border-appleGray-200 px-3 py-2 text-sm"
        />
        <p className="mt-1 text-xs text-appleGray-500">Pasting is turned off.</p>
        <ErrorText error={error} />
        <Buttons
          busy={busy}
          disabled={!matches}
          onClose={onClose}
          confirmLabel="Delete permanently"
        />
      </form>
    </Dialog>
  );
}
