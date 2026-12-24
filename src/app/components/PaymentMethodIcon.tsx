import { useEffect, useState } from "react";
import { Landmark } from "lucide-react";
import {
  resolvePaymentMethod,
  type PaymentMethodId,
  type PaymentMethodMeta,
} from "@/lib/paymentMethods";
import { cn } from "@/lib/utils";

interface PaymentMethodIconProps {
  /** Method id (e.g. "bkash") or legacy label (e.g. "bKash"). */
  method: string | PaymentMethodMeta | null | undefined;
  /** Tailwind size class for the badge (default `size-9`). */
  className?: string;
  /** Hide the small chain badge that crypto methods show (TRC20/ERC20). */
  hideBadge?: boolean;
}

const BRAND_3D_CLASS: Record<PaymentMethodId, string> = {
  bkash: "pay-logo-bkash",
  nagad: "pay-logo-nagad",
  rocket: "pay-logo-rocket",
  upay: "pay-logo-upay",
  bank: "pay-logo-bank-3d",
  usdt_trc20: "pay-logo-usdt_trc20",
  usdt_erc20: "pay-logo-usdt_erc20",
};

/**
 * Glossy 3D ceramic/jewel badge for a payment method.
 *
 * - Brand logos sit on a sculpted pearl-white 3D tile with a tinted extruded
 *   bottom lip, specular glass sheen, and brand-colored ambient shadow (so
 *   logos remain 100% sharp and accurate in both light and dark modes).
 * - Bank Transfer renders as a glossy 3D sapphire jewel tile matching the
 *   rest of the app's `<Icon3D>` family.
 * - Crypto network pills (TRC20/ERC20) sit cleanly below the tile instead of
 *   overlapping the Tether mark. Zero inline styles (CSP-safe).
 */
export function PaymentMethodIcon({ method, className, hideBadge }: PaymentMethodIconProps) {
  const meta = typeof method === "string" || method == null ? resolvePaymentMethod(method) : method;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [meta?.iconUrl]);

  if (!meta) {
    return (
      <span
        role="img"
        aria-label="Payment method"
        className={cn(
          "icon-3d icon-3d-muted inline-flex size-9 shrink-0 items-center justify-center rounded-[11px]",
          className,
        )}
      >
        <Landmark className="size-5 sm:size-6 icon-3d-glyph" strokeWidth={2} aria-hidden="true" />
      </span>
    );
  }

  const showCryptoPill = meta.kind === "crypto" && !hideBadge && Boolean(meta.badge);

  // Real brand logo on a sculpted 3D enamel ceramic tile.
  if (meta.iconUrl && !imgFailed) {
    const iconBox = (
      <span
        className={cn(
          "pay-logo-3d inline-flex size-9 shrink-0 items-center justify-center rounded-[11px] p-1",
          BRAND_3D_CLASS[meta.id],
          className,
        )}
      >
        <img
          src={meta.iconUrl}
          alt={meta.label}
          width={48}
          height={48}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full rounded-[6px] object-contain"
        />
      </span>
    );

    if (!showCryptoPill) return iconBox;

    return (
      <span className="inline-flex shrink-0 flex-col items-center gap-1.5">
        {iconBox}
        <span
          aria-hidden="true"
          className={cn(
            "whitespace-nowrap rounded-full px-1.5 py-px text-[11px] font-semibold leading-tight tracking-wide",
            meta.chipClass ?? "bg-muted text-foreground",
          )}
        >
          {meta.badge}
        </span>
      </span>
    );
  }

  // Bank Transfer → glossy 3D sapphire jewel tile.
  if (meta.kind === "bank") {
    return (
      <span
        role="img"
        aria-label={meta.label}
        className={cn(
          "icon-3d icon-3d-primary pay-logo-bank-3d inline-flex size-9 shrink-0 items-center justify-center rounded-[11px]",
          className,
        )}
      >
        <Landmark className="size-5 sm:size-6 icon-3d-glyph" strokeWidth={2.1} aria-hidden="true" />
      </span>
    );
  }

  // Fallback monogram on a 3D pearl tile (zero inline styles).
  return (
    <span
      role="img"
      aria-label={meta.label}
      className={cn(
        "pay-logo-3d inline-flex size-9 shrink-0 items-center justify-center rounded-[11px] font-bold tracking-tight text-slate-900",
        BRAND_3D_CLASS[meta.id],
        className,
      )}
    >
      <span className="relative z-[1] text-xs leading-none" aria-hidden="true">
        {meta.badge ?? meta.label.charAt(0)}
      </span>
    </span>
  );
}
