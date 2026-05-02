import { useState } from "react";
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

  if (!meta) {
    return (
      <span
        className={cn(
          "inline-flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground",
          className,
        )}
      >
        <Building2 className="size-4" />
      </span>
    );
  }

  const fg = meta.brandText ?? "#FFFFFF";

  // Render the real brand logo whenever we have one and it loads.
  if (meta.iconUrl && !imgFailed) {
    return (
      <span
        className={cn(
          "relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white ring-1 ring-border/60",
          className,
        )}
        aria-label={meta.label}
      >
        <img
          src={meta.iconUrl}
          alt={meta.label}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain p-1"
        />
        {meta.kind === "crypto" && !hideBadge && meta.badge && (
          <span
            className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded px-1 py-px text-[8px] font-bold leading-none text-white shadow"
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
        className={cn(
          "inline-flex size-9 shrink-0 items-center justify-center rounded-lg",
          className,
        )}
        style={{ backgroundColor: meta.brandColor }}
        aria-label={meta.label}
      >
        <Building2 className="size-5" style={{ color: fg }} />
      </span>
    );
  }

  // Fallback monogram for any method without an iconUrl (or after a load error).
  return (
    <span
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-lg font-bold tracking-tight",
        className,
      )}
      style={{ backgroundColor: meta.brandColor, color: fg }}
      aria-label={meta.label}
    >
      <span className="text-[13px] leading-none">{meta.badge ?? meta.label.charAt(0)}</span>
    </span>
  );
}
