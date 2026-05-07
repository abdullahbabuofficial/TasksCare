/**
 * Normalize referral input from URL, localStorage, or manual signup field.
 * Codes issued by the API look like `U` + 10 uppercase hex chars.
 * Legacy links may use a referrer profile UUID.
 */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizeReferralCodeInput(raw: string | null | undefined): string | undefined {
  if (raw == null) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;

  if (UUID_RE.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  const code = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length < 6) return undefined;
  return code;
}

export function mergeReferralSources(
  manual: string | undefined,
  stored: string | null,
  queryRef: string | null,
): string | undefined {
  return (
    normalizeReferralCodeInput(manual) ??
    normalizeReferralCodeInput(queryRef ?? undefined) ??
    normalizeReferralCodeInput(stored ?? undefined)
  );
}
