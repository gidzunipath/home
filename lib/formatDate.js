// Dates are shown as day, month, year: 29 Nov 2026.
export const DATE_LOCALE = "en-GB";
export const DATE_OPTIONS = { day: "2-digit", month: "short", year: "numeric" };

export function formatDate(value, fallback = "—") {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString(DATE_LOCALE, DATE_OPTIONS);
}

export function formatDateTime(value, fallback = "—") {
  const day = formatDate(value, null);
  return day ? `${day}, ${new Date(value).toLocaleTimeString()}` : fallback;
}
