import { useEffect, useState } from "react";
import { Landmark } from "lucide-react";
import {
  resolvePaymentMethod,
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

/**
 * Crisp fintech badge for a payment method.
 *
 * - Brand logos sit on a sculpted pearl-white tile so logos remain sharp and
 *   accurate in both light and dark modes.
 * - Bank Transfer renders as a glossy 3D sapphire jewel tile matching the
 *   rest of the app's `<Icon3D>` family.
 * - Crypto network pills (TRC20/ERC20) sit cleanly below the tile instead of
 *   overlapping the Tether mark. Zero inline styles (CSP-safe).
 */
export function PaymentMethodIcon({
  method,
  className,
  hideBadge = false,
}: PaymentMethodIconProps) {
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

  // Real brand logo on a crisp white tile.
  if (meta.iconUrl && !imgFailed) {
    const iconBox = (
      <span
        className={cn(
          "pay-logo-3d inline-flex size-9 shrink-0 items-center justify-center rounded-[11px] p-1",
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

  // Fallback monogram badge — theme-aware surface.
  return (
    <span
      role="img"
      aria-label={meta.label}
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-[11px] border border-border bg-muted font-bold tracking-tight text-foreground",
        className,
      )}
    >
      <span className="text-xs leading-none" aria-hidden="true">
        {meta.badge ?? meta.label.charAt(0)}
      </span>
    </span>
  );
}
