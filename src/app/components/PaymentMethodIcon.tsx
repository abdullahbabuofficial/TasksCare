import { useEffect, useState } from "react";
import { Building2 } from "lucide-react";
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
 * Branded badge for a payment method.
 *
 * - When the method has an `iconUrl` (real brand logo PNG/JPG/WebP shipped
 *   under `/public/methods/`), render the image inside a clean white card.
 * - Crypto methods overlay the network badge (TRC20/ERC20) so the same
 *   Tether mark visually disambiguates the chain.
 * - When no logo is available (e.g. generic Bank), or the image fails to
 *   load, fall back to the brand-coloured monogram square.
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
          "inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground",
          className,
        )}
      >
        <Building2 className="size-4" aria-hidden="true" />
      </span>
    );
  }

  const fg = meta.brandText ?? "#FFFFFF";

  // Render the real brand logo whenever we have one and it loads.
  if (meta.iconUrl && !imgFailed) {
    return (
      <span
        className={cn(
          "relative inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-white ring-1 ring-border/60",
          className,
        )}
      >
        <span className="inline-flex h-full w-full items-center justify-center overflow-hidden rounded-[inherit]">
          <img
            src={meta.iconUrl}
            alt={meta.label}
            width={48}
            height={48}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-contain p-1"
          />
        </span>
        {meta.kind === "crypto" && !hideBadge && meta.badge && (
          <span
            aria-hidden="true"
            className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-1 py-px text-[10px] font-bold leading-tight text-white shadow"
            style={{ backgroundColor: "#0B0F19" }}
          >
            {meta.badge}
          </span>
        )}
      </span>
    );
  }

  // Bank → generic building icon over a brand-coloured tile.
  if (meta.kind === "bank") {
    return (
      <span
        role="img"
        aria-label={meta.label}
        className={cn(
          "inline-flex size-9 shrink-0 items-center justify-center rounded-lg",
          className,
        )}
        style={{ backgroundColor: meta.brandColor }}
      >
        <Building2 className="size-5" style={{ color: fg }} aria-hidden="true" />
      </span>
    );
  }

  // Fallback monogram for any method without an iconUrl (or after a load error).
  return (
    <span
      role="img"
      aria-label={meta.label}
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-lg font-bold tracking-tight",
        className,
      )}
      style={{ backgroundColor: meta.brandColor, color: fg }}
    >
      <span className="text-[13px] leading-none" aria-hidden="true">
        {meta.badge ?? meta.label.charAt(0)}
      </span>
    </span>
  );
}
