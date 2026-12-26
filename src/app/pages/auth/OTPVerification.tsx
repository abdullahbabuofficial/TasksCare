import { useState, useEffect, useCallback, useRef } from "react";
import { Shield, ArrowLeft, Clock, CheckCircle2, AlertCircle } from "lucide-react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Button } from "../../components/ui/button";
import { AuthCardShell, navigateToPublicPath } from "../../components/AuthCardShell";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "../../components/ui/input-otp";
import { toast } from "sonner";
import { fetchJsonWithTimeout } from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";
import { edgeAuthUrl, authFetchHeaders } from "@/lib/supabase/config";

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;

function cooldownStorageKey(purpose: string, email: string): string {
  return `tc_otp_resend_until:${purpose}:${email.toLowerCase()}`;
}

function readRemainingCooldown(purpose: string, email: string): number {
  if (typeof window === "undefined" || !email) return 0;
  try {
    const raw = window.sessionStorage.getItem(cooldownStorageKey(purpose, email));
    if (!raw) return 0;
    const expiresAt = Number(raw);
    if (!Number.isFinite(expiresAt)) return 0;
    return Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
  } catch {
    return 0;
  }
}

function writeCooldown(purpose: string, email: string, seconds: number): void {
  if (typeof window === "undefined" || !email) return;
  try {
    if (seconds > 0) {
      window.sessionStorage.setItem(
        cooldownStorageKey(purpose, email),
        String(Date.now() + seconds * 1000),
      );
    } else {
      window.sessionStorage.removeItem(cooldownStorageKey(purpose, email));
    }
  } catch {
    // Ignore storage errors in private browsing / restricted contexts.
  }
}

interface OTPVerificationProps {
  email?: string;
  sessionRefreshed?: boolean;
  purpose?: "verification" | "password-reset";
  onBack?: () => void;
  onNavigateToLogin?: () => void;
  onVerified?: (registrationToken?: string) => void;
}

export function OTPVerification({
  email,
  sessionRefreshed = false,
  purpose = "verification",
  onBack,
  onNavigateToLogin,
  onVerified,
}: OTPVerificationProps) {
  const normalizedEmail = email?.trim() ?? "";
  const hasEmail = Boolean(normalizedEmail);

  const [otp, setOtp] = useState("");
  const [isSendingInitial, setIsSendingInitial] = useState(hasEmail);
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(() =>
    readRemainingCooldown(purpose, normalizedEmail),
  );
  const [isResending, setIsResending] = useState(false);
  const [verified, setVerified] = useState(false);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState("");

  const sentRef = useRef(false);
  const inFlightRef = useRef(false);
  const verifyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const otpContainerRef = useRef<HTMLDivElement>(null);

  const focusOtpInput = useCallback(() => {
    window.requestAnimationFrame(() => {
      const input = otpContainerRef.current?.querySelector<HTMLInputElement>("input");
      input?.scrollIntoView({ block: "center" });
      input?.focus({ preventScroll: true });
    });
  }, []);

  const applyResendCooldown = useCallback(
    (seconds: number) => {
      const clamped = Math.max(0, Math.ceil(seconds));
      writeCooldown(purpose, normalizedEmail, clamped);
      setResendCooldown(clamped);
    },
    [normalizedEmail, purpose],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (verifyTimeoutRef.current !== null) {
        clearTimeout(verifyTimeoutRef.current);
        verifyTimeoutRef.current = null;
      }
    };
  }, []);

  // Countdown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => {
      const next = Math.max(0, resendCooldown - 1);
      setResendCooldown(next);
      if (next === 0) {
        writeCooldown(purpose, normalizedEmail, 0);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [normalizedEmail, purpose, resendCooldown]);

  const sendInitialOTP = useCallback(async () => {
    if (!normalizedEmail || sentRef.current || inFlightRef.current) return;
    sentRef.current = true;
    inFlightRef.current = true;
    setIsSendingInitial(true);

    try {
      const { response, data } = await fetchJsonWithTimeout(
        edgeAuthUrl("/auth/send-otp"),
        {
          method: "POST",
          headers: { ...authFetchHeaders },
          body: JSON.stringify({ email: normalizedEmail, purpose }),
        },
      );

      if (!mountedRef.current) return;

      if (!response.ok) {
        const errorMessage =
          typeof data.error === "string" && data.error.trim()
            ? data.error
            : "Failed to send verification code.";
        setSubmitError(errorMessage);
        return;
      }

      setSubmitError("");
      applyResendCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      console.error("Error sending initial OTP:", error);
      if (!mountedRef.current) return;
      const message =
        error instanceof Error && error.message.includes("timed out")
          ? error.message
          : "Failed to send verification code. Please try again.";
      setSubmitError(message);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsSendingInitial(false);
      }
    }
  }, [applyResendCooldown, normalizedEmail, purpose]);

  useEffect(() => {
    void sendInitialOTP();
  }, [sendInitialOTP]);

  const handleVerify = async (codeOverride?: string) => {
    if (inFlightRef.current || verified || !normalizedEmail) return;

    const code = codeOverride ?? otp;

    if (code.length !== OTP_LENGTH) {
      setSubmitError(`Please enter the complete ${OTP_LENGTH}-digit code.`);
      focusOtpInput();
      return;
    }

    setSubmitError("");
    inFlightRef.current = true;
    setIsVerifying(true);

    try {
      const { response, data } = await fetchJsonWithTimeout(
        edgeAuthUrl("/auth/verify-otp"),
        {
          method: "POST",
          headers: { ...authFetchHeaders },
          body: JSON.stringify({ email: normalizedEmail, otp: code, purpose }),
        },
      );

      if (!mountedRef.current) return;

      if (!response.ok) {
        const errorMessage =
          typeof data.error === "string" && data.error.trim()
            ? data.error
            : "Invalid verification code";
        if (
          typeof data.attemptsRemaining === "number" &&
          Number.isFinite(data.attemptsRemaining)
        ) {
          setAttemptsRemaining(data.attemptsRemaining);
          setSubmitError(
            `${errorMessage}. ${data.attemptsRemaining} ${
              data.attemptsRemaining === 1 ? "attempt" : "attempts"
            } remaining.`,
          );
        } else {
          setSubmitError(errorMessage);
        }
        setOtp("");
        focusOtpInput();
        return;
      }

      const registrationToken =
        typeof data?.registrationToken === "string" && data.registrationToken.trim()
          ? data.registrationToken.trim()
          : undefined;

      writeCooldown(purpose, normalizedEmail, 0);
      setSubmitError("");
      setVerified(true);

      // Small delay so users see confirmation before transitioning
      verifyTimeoutRef.current = setTimeout(() => {
        verifyTimeoutRef.current = null;
        if (mountedRef.current) {
          onVerified?.(registrationToken);
        }
      }, 450);
    } catch (error) {
      console.error("Error verifying OTP:", error);
      if (!mountedRef.current) return;
      const message =
        error instanceof Error && error.message.includes("timed out")
          ? error.message
          : "Failed to verify code. Please try again.";
      setSubmitError(message);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsVerifying(false);
      }
    }
  };

  const handleResend = async () => {
    if (inFlightRef.current || verified || !normalizedEmail) return;
    if (resendCooldown > 0) return;

    inFlightRef.current = true;
    setIsResending(true);

    try {
      const { response, data } = await fetchJsonWithTimeout(
        edgeAuthUrl("/auth/resend-otp"),
        {
          method: "POST",
          headers: { ...authFetchHeaders },
          body: JSON.stringify({ email: normalizedEmail, purpose }),
        },
      );

      if (!mountedRef.current) return;

      if (!response.ok) {
        if (typeof data.waitTime === "number" && data.waitTime > 0) {
          const waitSeconds = Math.ceil(data.waitTime);
          setSubmitError(`Please wait ${waitSeconds} seconds before resending.`);
          applyResendCooldown(waitSeconds);
        } else {
          const errorMessage =
            typeof data.error === "string" && data.error.trim()
              ? data.error
              : "Failed to resend verification code.";
          setSubmitError(errorMessage);
        }
        return;
      }

      toast.success(`New verification code sent to ${normalizedEmail}`, {
        icon: <CheckCircle2 className="size-4" aria-hidden="true" />,
        duration: 4000,
      });

      setOtp("");
      setSubmitError("");
      setAttemptsRemaining(null);
      applyResendCooldown(RESEND_COOLDOWN_SECONDS);
      focusOtpInput();
    } catch (error) {
      console.error("Error resending OTP:", error);
      if (!mountedRef.current) return;
      const message =
        error instanceof Error && error.message.includes("timed out")
          ? error.message
          : "Failed to resend code. Please try again.";
      setSubmitError(message);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsResending(false);
      }
    }
  };

  const isBusy = isSendingInitial || isVerifying || isResending;

  if (!hasEmail) {
    return (
      <AuthCardShell maxWidth="md">
        <div className="text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 sm:size-14">
            <Shield className="size-6 text-primary sm:size-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Verify your account</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {sessionRefreshed
              ? "Your registration session refreshed before verification finished. Please re-enter your details on Sign up to receive a fresh code."
              : "Start registration first so we know where to send your 6-digit verification code."}
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {onBack ? (
            <Button type="button" size="lg" className="h-11 w-full font-semibold" onClick={onBack}>
              Go to sign up
            </Button>
          ) : (
            <Button asChild size="lg" className="h-11 w-full font-semibold">
              <a
                href={buildFullPath("/sign-up")}
                onClick={(e) => navigateToPublicPath(e, "/sign-up")}
              >
                Go to sign up
              </a>
            </Button>
          )}

          {onNavigateToLogin ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 w-full"
              onClick={onNavigateToLogin}
            >
              Back to sign in
            </Button>
          ) : (
            <Button asChild variant="outline" size="lg" className="h-11 w-full">
              <a
                href={buildFullPath("/sign-in")}
                onClick={(e) => navigateToPublicPath(e, "/sign-in")}
              >
                Back to sign in
              </a>
            </Button>
          )}
        </div>
      </AuthCardShell>
    );
  }

  return (
    <AuthCardShell
      maxWidth="md"
      stepLabel={purpose === "verification" ? "Step 1 of 3" : undefined}
    >
      {onBack && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBack}
          className="-ml-2 self-start min-h-11 gap-2 [@media(pointer:fine)]:min-h-9"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back
        </Button>
      )}

      <div className="text-center">
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 sm:size-14 [@media(max-height:500px)]:hidden">
          <Shield className="size-6 text-primary sm:size-7" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Verify your account</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter the 6-digit code sent to{" "}
          <strong className="break-all text-foreground">{normalizedEmail}</strong>
        </p>
        {onBack && (
          <Button
            type="button"
            variant="link"
            onClick={onBack}
            disabled={isBusy || verified}
            className="mt-0.5 inline-flex h-auto min-h-11 items-center px-1.5 text-xs font-medium [@media(pointer:fine)]:min-h-9"
          >
            Wrong email? Edit
          </Button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleVerify();
        }}
        noValidate
        className="space-y-5"
      >
        {submitError && (
          <div
            id="otp-submit-error"
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive-text"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        <div ref={otpContainerRef} className="flex justify-center">
          <InputOTP
            maxLength={OTP_LENGTH}
            value={otp}
            onChange={(val) => {
              setOtp(val);
              if (submitError) setSubmitError("");
            }}
            onComplete={(value) => {
              if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
              }
              void handleVerify(value);
            }}
            enterKeyHint="go"
            pattern={REGEXP_ONLY_DIGITS}
            aria-label="6-digit verification code"
            aria-invalid={Boolean(submitError) || undefined}
            aria-describedby={submitError ? "otp-submit-error" : undefined}
            disabled={isBusy || verified}
            containerClassName="gap-1.5 sm:gap-2"
          >
            <InputOTPGroup className="gap-1.5">
              <InputOTPSlot
                index={0}
                data-invalid={Boolean(submitError) || undefined}
                className="h-12 w-11"
              />
              <InputOTPSlot
                index={1}
                data-invalid={Boolean(submitError) || undefined}
                className="h-12 w-11"
              />
              <InputOTPSlot
                index={2}
                data-invalid={Boolean(submitError) || undefined}
                className="h-12 w-11"
              />
            </InputOTPGroup>
            <InputOTPSeparator className="text-muted-foreground" />
            <InputOTPGroup className="gap-1.5">
              <InputOTPSlot
                index={3}
                data-invalid={Boolean(submitError) || undefined}
                className="h-12 w-11"
              />
              <InputOTPSlot
                index={4}
                data-invalid={Boolean(submitError) || undefined}
                className="h-12 w-11"
              />
              <InputOTPSlot
                index={5}
                data-invalid={Boolean(submitError) || undefined}
                className="h-12 w-11"
              />
            </InputOTPGroup>
          </InputOTP>
        </div>

        {isSendingInitial && (
          <p role="status" aria-live="polite" className="text-center text-sm text-muted-foreground">
            Sending verification code…
          </p>
        )}

        {verified && (
          <p role="status" aria-live="polite" className="text-center text-sm font-medium text-success-text">
            Verification complete. Continuing…
          </p>
        )}

        <Button
          type="submit"
          loading={isVerifying}
          className="h-11 w-full font-semibold"
          size="lg"
          disabled={isBusy || verified || otp.length !== OTP_LENGTH}
        >
          {verified ? "Verified!" : isVerifying ? "Verifying…" : "Verify code"}
        </Button>

        {attemptsRemaining !== null && attemptsRemaining < 5 && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground"
          >
            <AlertCircle className="size-4 shrink-0 text-warning" aria-hidden="true" />
            <span>
              <strong className="tabular-nums">{attemptsRemaining}</strong>{" "}
              {attemptsRemaining === 1 ? "attempt" : "attempts"} remaining
            </span>
          </div>
        )}

        <div className="space-y-3">
          <p className="text-center text-sm text-muted-foreground">
            Didn&apos;t receive the code?
          </p>

          {resendCooldown > 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-lg bg-muted/50 p-3 text-sm">
              <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
              <span className="text-muted-foreground">
                Resend available in{" "}
                <strong className="tabular-nums text-foreground">{resendCooldown}s</strong>
              </span>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              loading={isResending}
              className="h-11 w-full font-medium"
              onClick={handleResend}
              disabled={isBusy || verified || resendCooldown > 0}
            >
              {isResending ? "Sending…" : "Resend code"}
            </Button>
          )}
        </div>
      </form>
    </AuthCardShell>
  );
}
