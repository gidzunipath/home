"use client";

const PAGE_SIZES = [25, 50, 100];

const BUTTON =
  "rounded-lg border border-appleGray-200 bg-white px-3 py-1.5 font-medium text-appleGray-700 hover:bg-appleGray-50 disabled:opacity-40";

export default function Pagination({ total, page, pageSize, onPage, onPageSize }) {
  const pageCount = Math.max(Math.ceil(total / pageSize), 1);
  const start = (page - 1) * pageSize;
  const buttons = [
    ["First", 1, page === 1],
    ["Previous", page - 1, page === 1],
    ["Next", page + 1, page >= pageCount],
    ["Last", pageCount, page >= pageCount],
  ];

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-appleGray-600">
      <label className="flex items-center gap-2">
        Rows per page
        <select
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
          className="!w-20 rounded-xl border border-appleGray-200 bg-white px-3 py-2 text-sm"
        >
          {PAGE_SIZES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <span>
        {total ? start + 1 : 0}–{Math.min(start + pageSize, total)} of{" "}
        {total.toLocaleString()} · Page {page} of {pageCount}
      </span>
      <nav className="flex items-center gap-2" aria-label="Pagination">
        {buttons.map(([label, target, disabled]) => (
          <button
            key={label}
            type="button"
            onClick={() => onPage(target)}
            disabled={disabled}
            className={BUTTON}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
