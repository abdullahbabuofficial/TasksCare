"use client";

import * as React from "react";
import { OTPInput, OTPInputContext } from "input-otp";
import { MinusIcon } from "lucide-react";

import { cn } from "./utils";

const defaultNumericPasteTransformer = (pasted: string) =>
  pasted.replace(/\D/g, "");

const InputOTPInvalidContext = React.createContext(false);

function InputOTP({
  className,
  containerClassName,
  inputMode = "numeric",
  autoComplete = "one-time-code",
  pasteTransformer = defaultNumericPasteTransformer,
  ...props
}: React.ComponentProps<typeof OTPInput> & {
  containerClassName?: string;
}) {
  const isInvalid =
    props["aria-invalid"] === true || props["aria-invalid"] === "true";

  return (
    <InputOTPInvalidContext.Provider value={isInvalid}>
      <OTPInput
        data-slot="input-otp"
        inputMode={inputMode}
        autoComplete={autoComplete}
        pasteTransformer={pasteTransformer}
        containerClassName={cn(
          "flex max-w-full items-center gap-1 min-[360px]:gap-1.5 sm:gap-2 has-disabled:opacity-50",
          containerClassName,
        )}
        className={cn("text-base disabled:cursor-not-allowed", className)}
        {...props}
      />
    </InputOTPInvalidContext.Provider>
  );
}

function InputOTPGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-otp-group"
      className={cn("flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2", className)}
      {...props}
    />
  );
}

function InputOTPSlot({
  index,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  index: number;
}) {
  const inputOTPContext = React.useContext(OTPInputContext);
  const parentInvalid = React.useContext(InputOTPInvalidContext);
  const { char, hasFakeCaret, isActive } = inputOTPContext?.slots[index] ?? {};
  const slotProps = props as React.ComponentProps<"div"> & {
    "data-invalid"?: boolean | "true" | "false";
  };
  const invalidAttr =
    slotProps["data-invalid"] ??
    (props["aria-invalid"] === true || props["aria-invalid"] === "true" || parentInvalid
      ? true
      : undefined);

  return (
    <div
      data-slot="input-otp-slot"
      data-active={isActive}
      data-invalid={invalidAttr}
      className={cn(
        "border-input bg-input-background dark:bg-input/30 relative flex h-11 w-9 min-w-0 min-[360px]:h-12 min-[360px]:w-10 min-[400px]:w-11 sm:h-12 sm:w-12 items-center justify-center rounded-lg border text-base font-medium tabular-nums shadow-sm dark:shadow-none transition-all outline-none",
        "data-[active=true]:z-10 data-[active=true]:border-ring data-[active=true]:ring-[3px] data-[active=true]:ring-ring/50",
        "aria-invalid:border-destructive data-[invalid=true]:border-destructive",
        "data-[active=true]:aria-invalid:border-destructive data-[active=true]:aria-invalid:ring-destructive/20 dark:data-[active=true]:aria-invalid:ring-destructive/40",
        "data-[active=true]:data-[invalid=true]:border-destructive data-[active=true]:data-[invalid=true]:ring-destructive/20 dark:data-[active=true]:data-[invalid=true]:ring-destructive/40",
        className,
      )}
      {...props}
    >
      {char}
      {hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="animate-caret-blink bg-foreground h-4 w-px duration-1000" />
        </div>
      )}
    </div>
  );
}

function InputOTPSeparator({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-otp-separator"
      role="separator"
      className={cn("px-0 sm:px-0.5", className)}
      {...props}
    >
      <MinusIcon className="size-2.5 sm:size-4" aria-hidden="true" />
    </div>
  );
}

export { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator };
