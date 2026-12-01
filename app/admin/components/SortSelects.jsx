"use client";

// One dropdown per sort field. Only one field orders the list at a time, so
// choosing from one dropdown resets the others.
export default function SortSelects({ groups, value, fallback, onChange }) {
  return groups.map((group) => {
    const active = group.options.some(([option]) => option === value);
    return (
      <select
        key={group.label}
        value={active ? value : ""}
        onChange={(e) => onChange(e.target.value || fallback)}
        aria-label={`Sort by ${group.label.toLowerCase()}`}
        className={`rounded-xl border bg-white px-3 py-2 text-sm text-appleGray-800 ${
          active ? "border-sky-400" : "border-appleGray-200"
        }`}
      >
        <option value="">{group.label}</option>
        {group.options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    );
  });
}
