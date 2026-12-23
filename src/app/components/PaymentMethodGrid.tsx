import type * as React from "react";
import { Check } from "lucide-react";
import { Label } from "./ui/label";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { PaymentMethodIcon } from "./PaymentMethodIcon";
import {
  PAYMENT_METHODS,
  type PaymentMethodMeta,
} from "@/lib/paymentMethods";
import { cn } from "@/lib/utils";

export type PaymentMethodConfig = PaymentMethodMeta;

export interface PaymentMethodGridProps {
  value: string;
  onChange: (id: string) => void;
  methods?: PaymentMethodConfig[];
  idPrefix?: string;
  name?: string;
  renderStatus?: (id: string) => React.ReactNode;
  disabled?: boolean;
  className?: string;
}

/**
 * Reusable 4+3 grouped 3D ceramic payment method picker.
 *
 * Group 1: Mobile wallets (bKash, Nagad, Rocket, Upay) — `grid-cols-2 sm:grid-cols-4`.
 * Group 2: Bank & crypto (Bank Transfer, USDT TRC20, USDT ERC20) — `grid-cols-2 sm:grid-cols-3`.
 *
 * Zero inline styles (strict CSP safe) with visible keyboard focus rings
 * (`has-[:focus-visible]` + `focus-within`) for WCAG 2.4.7 compliance.
 */
export function PaymentMethodGrid({
  value,
  onChange,
  methods = PAYMENT_METHODS,
  idPrefix = "pm",
  name,
  renderStatus,
  disabled = false,
  className,
}: PaymentMethodGridProps) {
  const mobileWallets = methods.filter((m) => m.kind === "mobile_wallet");
  const bankAndCrypto = methods.filter((m) => m.kind !== "mobile_wallet");

  const renderMethodCard = (m: PaymentMethodConfig, extraClass?: string) => {
    const isActive = value === m.id;
    const isUsdt = m.kind === "crypto";
    const itemId = `${idPrefix}-${m.id}`;

    return (
      <Label
        key={m.id}
        htmlFor={itemId}
        className={cn(
          "group relative flex min-w-0 cursor-pointer touch-manipulation flex-col items-center justify-center gap-1.5 rounded-2xl border px-2.5 py-2.5 text-center transition-[transform,border-color,background-color,box-shadow] duration-150 active:scale-[0.98] sm:px-3 sm:py-2.5",
          "has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50 focus-within:ring-[3px] focus-within:ring-ring/50",
          isActive
            ? "border-primary bg-primary/[0.06] ring-2 ring-primary/15 shadow-xs dark:bg-primary/[0.12]"
            : "bg-card border-border/80 hover:-translate-y-px hover:border-border hover:bg-muted/30 hover:shadow-xs dark:bg-card dark:border-white/[0.09] dark:hover:border-white/[0.18]",
          disabled && "cursor-not-allowed opacity-60",
          extraClass,
        )}
      >
        <RadioGroupItem
          value={m.id}
          id={itemId}
          aria-label={m.label}
          disabled={disabled}
          className="sr-only"
        />
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs"
          >
            <Check className="size-3" strokeWidth={3} />
          </span>
        )}
        <PaymentMethodIcon
          method={m}
          hideBadge
          className="size-12 rounded-[14px]"
        />
        <div className="w-full min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center justify-center gap-1">
            <span className="text-xs font-semibold leading-tight text-foreground">
              {isUsdt ? "USDT" : m.label}
            </span>
            {isUsdt && m.badge && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-px text-[11px] font-semibold leading-tight",
                  m.chipClass ?? "bg-muted text-foreground",
                )}
              >
                {m.badge}
              </span>
            )}
          </div>
          <p className="truncate text-[11px] leading-tight text-muted-foreground">
            {m.description}
          </p>
        </div>
        {renderStatus ? renderStatus(m.id) : null}
      </Label>
    );
  };

  return (
    <RadioGroup
      value={value}
      onValueChange={onChange}
      name={name}
      disabled={disabled}
      className={cn("space-y-3", className)}
    >
      {mobileWallets.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium text-muted-foreground">
            Mobile wallets
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {mobileWallets.map((m) => renderMethodCard(m))}
          </div>
        </div>
      )}

      {bankAndCrypto.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium text-muted-foreground">
            Bank &amp; crypto
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {bankAndCrypto.map((m, idx) =>
              renderMethodCard(
                m,
                idx === 0 && bankAndCrypto.length === 3
                  ? "col-span-2 sm:col-span-1"
                  : undefined,
              ),
            )}
          </div>
        </div>
      )}
    </RadioGroup>
  );
}
