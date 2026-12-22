/**
 * Payment methods — single source of truth for deposit & withdrawal surfaces.
 *
 * Supported methods:
 *   • bKash, Nagad, Rocket, Upay  (Bangladeshi mobile wallets)
 *   • Bank Transfer               (BDT bank)
 *   • USDT (TRC20)                (Tether on TRON)
 *   • USDT (ERC20)                (Tether on Ethereum)
 *
 * IDs are stable lowercase machine values that get persisted in
 * `transactions.meta.method`. The display label, brand colour, and account-
 * field schema are derived here so worker, agent and admin UIs stay aligned.
 */

export type PaymentMethodId =
  | "bkash"
  | "nagad"
  | "rocket"
  | "upay"
  | "bank"
  | "usdt_trc20"
  | "usdt_erc20";

export type PaymentMethodKind = "mobile_wallet" | "bank" | "crypto";

export interface PaymentMethodMeta {
  id: PaymentMethodId;
  /** Short label shown to users. */
  label: string;
  /** Sub-label / description shown in the picker card. */
  description: string;
  kind: PaymentMethodKind;
  /** Hex brand colour for the icon background. */
  brandColor: string;
  /** Hex foreground (monogram / text) colour. Defaults to white. */
  brandText?: string;
  /** Soft 2D light-colored card surface classes (light + dark adaptive). */
  softBgClass: string;
  /** Selected-state border/ring/surface classes for picker cards. */
  selectedClass: string;
  /** Tag badge classes for crypto chain pills (e.g. "TRC20"). */
  chipClass?: string;
  /** Tag line shown on the icon (e.g. "TRC20"). */
  badge?: string;
  /**
   * Public URL to the brand logo (PNG/JPG/WebP) inside `/public/methods/`.
   * When present the icon component renders the actual logo on a white card;
   * when absent we fall back to a coloured monogram badge.
   */
  iconUrl?: string;
  /** Account field label shown in the form. */
  accountLabel: string;
  /** Placeholder shown in the account field. */
  accountPlaceholder: string;
  /** Whether the "Account name" field is required. False for crypto. */
  requiresAccountName: boolean;
}

export const PAYMENT_METHODS: PaymentMethodMeta[] = [
  {
    id: "bkash",
    label: "bKash",
    description: "Mobile wallet",
    kind: "mobile_wallet",
    brandColor: "#E2136E",
    softBgClass:
      "bg-[#FDF2F7] border-[#F6C8DD] text-[#9D174D] dark:bg-[#E2136E]/[0.14] dark:border-[#E2136E]/35 dark:text-[#FBCFE8]",
    selectedClass:
      "border-[#E2136E] bg-[#FCE7F1] ring-2 ring-[#E2136E]/20 dark:bg-[#E2136E]/[0.22] dark:ring-[#F472B6]/30",
    badge: "bK",
    iconUrl: "/methods/bkash.png",
    accountLabel: "bKash account number",
    accountPlaceholder: "01XXXXXXXXX",
    requiresAccountName: true,
  },
  {
    id: "nagad",
    label: "Nagad",
    description: "Mobile wallet",
    kind: "mobile_wallet",
    brandColor: "#EA580C",
    softBgClass:
      "bg-[#FEF4EE] border-[#FAD2BC] text-[#9A3412] dark:bg-[#EA580C]/[0.14] dark:border-[#EA580C]/35 dark:text-[#FED7AA]",
    selectedClass:
      "border-[#EA580C] bg-[#FDECE2] ring-2 ring-[#EA580C]/20 dark:bg-[#EA580C]/[0.22] dark:ring-[#FB923C]/30",
    badge: "N",
    iconUrl: "/methods/nagad.jpg",
    accountLabel: "Nagad account number",
    accountPlaceholder: "01XXXXXXXXX",
    requiresAccountName: true,
  },
  {
    id: "rocket",
    label: "Rocket",
    description: "DBBL mobile",
    kind: "mobile_wallet",
    brandColor: "#8B1F8B",
    softBgClass:
      "bg-[#F9F0FA] border-[#E5C6EA] text-[#6B21A8] dark:bg-[#9333EA]/[0.16] dark:border-[#A855F7]/35 dark:text-[#E9D5FF]",
    selectedClass:
      "border-[#8B1F8B] bg-[#F3E1F5] ring-2 ring-[#8B1F8B]/20 dark:bg-[#9333EA]/[0.24] dark:ring-[#C084FC]/30",
    badge: "R",
    iconUrl: "/methods/rocket.png",
    accountLabel: "Rocket account number",
    accountPlaceholder: "01XXXXXXXXXX",
    requiresAccountName: true,
  },
  {
    id: "upay",
    label: "Upay",
    description: "Mobile wallet",
    kind: "mobile_wallet",
    brandColor: "#0E5BB8",
    softBgClass:
      "bg-[#EFF6FF] border-[#C6DDFD] text-[#1E40AF] dark:bg-[#2563EB]/[0.15] dark:border-[#3B82F6]/35 dark:text-[#BFDBFE]",
    selectedClass:
      "border-[#0E5BB8] bg-[#E2EEFE] ring-2 ring-[#0E5BB8]/20 dark:bg-[#2563EB]/[0.24] dark:ring-[#60A5FA]/30",
    badge: "U",
    iconUrl: "/methods/upay.webp",
    accountLabel: "Upay account number",
    accountPlaceholder: "01XXXXXXXXX",
    requiresAccountName: true,
  },
  {
    id: "bank",
    label: "Bank Transfer",
    description: "BDT bank",
    kind: "bank",
    brandColor: "#1F6FEB",
    softBgClass:
      "bg-[#EDF3FE] border-[#C2D8FD] text-[#1D4ED8] dark:bg-[#1F6FEB]/[0.15] dark:border-[#3B82F6]/35 dark:text-[#93C5FD]",
    selectedClass:
      "border-[#1F6FEB] bg-[#E0ECFD] ring-2 ring-[#1F6FEB]/20 dark:bg-[#1F6FEB]/[0.24] dark:ring-[#60A5FA]/30",
    accountLabel: "Bank account number",
    accountPlaceholder: "10–20 digits",
    requiresAccountName: true,
  },
  {
    id: "usdt_trc20",
    label: "USDT (TRC20)",
    description: "TRON network",
    kind: "crypto",
    brandColor: "#26A17B",
    brandText: "#0f172a",
    softBgClass:
      "bg-[#ECF9F4] border-[#B6E6D5] text-[#065F46] dark:bg-[#10B981]/[0.14] dark:border-[#34D399]/35 dark:text-[#A7F3D0]",
    selectedClass:
      "border-[#059669] bg-[#DDF4EC] ring-2 ring-[#059669]/20 dark:bg-[#10B981]/[0.22] dark:ring-[#34D399]/30",
    chipClass:
      "bg-[#047857]/12 text-[#065F46] ring-1 ring-[#047857]/20 dark:bg-[#34D399]/20 dark:text-[#A7F3D0] dark:ring-[#34D399]/30",
    badge: "TRC20",
    iconUrl: "/methods/usdt-trc20.png",
    accountLabel: "USDT TRC20 address",
    accountPlaceholder: "T…",
    requiresAccountName: false,
  },
  {
    id: "usdt_erc20",
    label: "USDT (ERC20)",
    description: "Ethereum network",
    kind: "crypto",
    brandColor: "#0D9488",
    brandText: "#0f172a",
    softBgClass:
      "bg-[#EDF8F8] border-[#B8E3E2] text-[#115E59] dark:bg-[#14B8A6]/[0.14] dark:border-[#2DD4BF]/35 dark:text-[#99F6E4]",
    selectedClass:
      "border-[#0D9488] bg-[#DCF2F1] ring-2 ring-[#0D9488]/20 dark:bg-[#14B8A6]/[0.22] dark:ring-[#2DD4BF]/30",
    chipClass:
      "bg-[#0F766E]/12 text-[#115E59] ring-1 ring-[#0F766E]/20 dark:bg-[#2DD4BF]/20 dark:text-[#99F6E4] dark:ring-[#2DD4BF]/30",
    badge: "ERC20",
    iconUrl: "/methods/usdt-erc20.png",
    accountLabel: "USDT ERC20 address",
    accountPlaceholder: "0x…",
    requiresAccountName: false,
  },
];

const METHODS_BY_ID = new Map(PAYMENT_METHODS.map((m) => [m.id, m]));

/**
 * Resolve a method by id. Also accepts legacy display labels ("bKash",
 * "Nagad", "Bank Transfer") so historical transactions still render correctly.
 */
export function resolvePaymentMethod(value: string | null | undefined): PaymentMethodMeta | null {
  if (!value) return null;
  const direct = METHODS_BY_ID.get(value as PaymentMethodId);
  if (direct) return direct;
  const lower = value.toLowerCase().trim();
  const labelMatch = PAYMENT_METHODS.find(
    (m) => m.label.toLowerCase() === lower || m.id === lower,
  );
  if (labelMatch) return labelMatch;
  if (lower.includes("bkash")) return METHODS_BY_ID.get("bkash") ?? null;
  if (lower.includes("nagad")) return METHODS_BY_ID.get("nagad") ?? null;
  if (lower.includes("rocket")) return METHODS_BY_ID.get("rocket") ?? null;
  if (lower.includes("upay")) return METHODS_BY_ID.get("upay") ?? null;
  if (lower.includes("trc")) return METHODS_BY_ID.get("usdt_trc20") ?? null;
  if (lower.includes("erc")) return METHODS_BY_ID.get("usdt_erc20") ?? null;
  if (lower.includes("bank")) return METHODS_BY_ID.get("bank") ?? null;
  return null;
}

export function paymentMethodLabel(value: string | null | undefined): string {
  return resolvePaymentMethod(value)?.label ?? value ?? "—";
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const BD_PHONE_REGEX = /^(\+?880|0)?1[3-9]\d{8}$/;
const BANK_ACCOUNT_REGEX = /^\d{10,20}$/;
/** TRON: starts with `T`, 34 base58 chars total. */
const TRC20_REGEX = /^T[A-HJ-NP-Za-km-z1-9]{33}$/;
/** Ethereum: 0x + 40 hex chars. */
const ERC20_REGEX = /^0x[a-fA-F0-9]{40}$/;

/**
 * Validate the supplied account value against the method's expected format.
 * Returns null on success, or a human-friendly error string on failure.
 */
export function validateAccountForMethod(value: string, methodId: PaymentMethodId): string | null {
  const cleaned = value.replace(/\s/g, "");
  if (!cleaned) return "Account is required";
  const meta = METHODS_BY_ID.get(methodId);
  if (!meta) return null;

  switch (meta.kind) {
    case "mobile_wallet":
      return BD_PHONE_REGEX.test(cleaned)
        ? null
        : "Invalid phone number — expected 11 digits like 01XXXXXXXXX";
    case "bank":
      return BANK_ACCOUNT_REGEX.test(cleaned)
        ? null
        : "Bank account must be 10–20 digits";
    case "crypto":
      if (methodId === "usdt_trc20") {
        return TRC20_REGEX.test(cleaned)
          ? null
          : "Invalid TRC20 address — expected 34 chars starting with 'T'";
      }
      if (methodId === "usdt_erc20") {
        return ERC20_REGEX.test(cleaned)
          ? null
          : "Invalid ERC20 address — expected 0x followed by 40 hex chars";
      }
      return null;
    default:
      return null;
  }
}
