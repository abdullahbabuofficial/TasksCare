/** CSV helpers with spreadsheet formula-injection neutralization, RFC 4180 escaping, and browser download. */

const FORMULA_TRIGGER_RE = /^[\s\t\r]*[=+\-@]|^[\t\r]/;
const SAFE_SIGNED_NUMBER_RE = /^[+-]\d+(?:\.\d+)?$/;

/**
 * Escape a single CSV cell or header:
 * 1. Neutralizes spreadsheet formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`,
 *    including after leading whitespace) with a leading single quote (`'`),
 *    while preserving plain signed numeric literals like `-12.50` or `+5`.
 * 2. Applies RFC 4180 quoting (`"` doubled, wrapped in quotes when containing
 *    `,`, `"`, `\n`, or `\r`).
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = value instanceof Date ? value.toISOString() : String(value);
  if (FORMULA_TRIGGER_RE.test(text) && !SAFE_SIGNED_NUMBER_RE.test(text)) {
    text = `'${text}`;
  }
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Alias for `escapeCsvCell` kept for backward compatibility. */
export const csvField = escapeCsvCell;

/** Build a CSV document from a header row and data rows. */
export function buildCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

/** Trigger a client-side download of CSV content. */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
