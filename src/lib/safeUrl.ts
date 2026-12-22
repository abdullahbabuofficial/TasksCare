/**
 * Shared URL validation & sanitization helpers to block javascript:/data:/vbscript:,
 * protocol-relative redirects, and control-character injection in links and images.
 */

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;

function isSafeRelativePath(value: string): boolean {
  return value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\");
}

function isSafeHttpAbsoluteUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Returns true if `url` is a valid `https:` / `http:` URL or a safe same-origin
 * relative `/` path (rejecting protocol-relative `//`, `/\`, control characters,
 * `javascript:`, `data:`, and other non-HTTP schemes).
 */
export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return false;
  if (isSafeRelativePath(trimmed)) return true;
  return isSafeHttpAbsoluteUrl(trimmed);
}

/**
 * Returns true if `url` is safe to render as an image source (`https:`, `http:`,
 * or a safe same-origin relative `/` path — rejecting `javascript:`, `data:`,
 * protocol-relative `//`, and control characters).
 */
export function isSafeImageUrl(url: string | null | undefined): boolean {
  return isSafeHttpUrl(url);
}

/**
 * Sanitizes a user-supplied external website URL.
 * Returns the trimmed valid `http:` or `https:` URL, or `""` if invalid/unsafe.
 */
export function sanitizeWebsiteUrl(url: string | null | undefined): string {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return "";
  return isSafeHttpAbsoluteUrl(trimmed) ? trimmed : "";
}
