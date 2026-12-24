import { useState, useEffect, useCallback, useRef } from "react";
import { Shield, ArrowLeft, Clock, CheckCircle2, AlertCircle } from "lucide-react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { BrandLogo } from "../../components/BrandLogo";
import { ThemeToggleButton } from "../../components/ThemeToggleButton";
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

interface OTPVerificationProps {
  phone?: string;
  email?: string;
  purpose?: "verification" | "password-reset";
  onBack?: () => void;
  onVerified?: (registrationToken?: string) => void;
}

export function OTPVerification({
  phone: _phone,
  email,
  purpose = "verification",
  onBack,
  onVerified,
}: OTPVerificationProps) {
  const normalizedEmail = email?.trim() ?? "";
  const hasEmail = Boolean(normalizedEmail);

  const [otp, setOtp] = useState("");
  const [isSendingInitial, setIsSendingInitial] = useState(hasEmail);
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);
  const [verified, setVerified] = useState(false);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState("");

  const sentRef = useRef(false);
  const inFlightRef = useRef(false);
  const verifyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const otpContainerRef = useRef<HTMLDivElement>(null);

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
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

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
            : "Failed to send OTP";
        setSubmitError(errorMessage);
        toast.error(errorMessage);
        return;
      }

      setSubmitError("");
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success("Verification code sent to your email");
    } catch (error) {
      console.error("Error sending initial OTP:", error);
      if (!mountedRef.current) return;
      const message =
        error instanceof Error && error.message.includes("timed out")
          ? error.message
          : "Failed to send verification code";
      setSubmitError(message);
      toast.error(message);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsSendingInitial(false);
      }
    }
  }, [normalizedEmail, purpose]);

  useEffect(() => {
    void sendInitialOTP();
  }, [sendInitialOTP]);

  const handleVerify = async (codeOverride?: string) => {
    if (inFlightRef.current || verified) return;

    const code = codeOverride ?? otp;

    if (!normalizedEmail) {
      toast.error("Please start registration again to receive a verification code");
      return;
    }

    if (code.length !== OTP_LENGTH) {
      const msg = `Please enter complete ${OTP_LENGTH}-digit code`;
      setSubmitError(msg);
      toast.error(msg);
      const input = otpContainerRef.current?.querySelector<HTMLInputElement>("input");
      input?.scrollIntoView({ block: "center" });
      input?.focus({ preventScroll: true });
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
          const fullMsg = `${errorMessage}. ${data.attemptsRemaining} attempts remaining.`;
          setSubmitError(fullMsg);
          toast.error(fullMsg);
        } else {
          setSubmitError(errorMessage);
          toast.error(errorMessage);
        }
        return;
      }

      const registrationToken =
        typeof data?.registrationToken === "string" && data.registrationToken.trim()
          ? data.registrationToken.trim()
          : undefined;

      setSubmitError("");
      setVerified(true);
      toast.success("Verification successful!", {
        icon: <CheckCircle2 className="size-4" aria-hidden="true" />,
      });

      // Small delay for better UX
      verifyTimeoutRef.current = setTimeout(() => {
        verifyTimeoutRef.current = null;
        if (mountedRef.current) {
          onVerified?.(registrationToken);
        }
      }, 500);
    } catch (error) {
      console.error("Error verifying OTP:", error);
      if (!mountedRef.current) return;
      const message =
        error instanceof Error && error.message.includes("timed out")
          ? error.message
          : "Failed to verify code. Please try again.";
      setSubmitError(message);
      toast.error(message);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsVerifying(false);
      }
    }
  };

  const handleResend = async () => {
    if (inFlightRef.current || verified) return;

    if (!normalizedEmail) {
      toast.error("Please start registration again to receive a verification code");
      return;
    }

    if (resendCooldown > 0) {
      toast.error(`Please wait ${resendCooldown} seconds before resending`);
      return;
    }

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
          const msg = `Please wait ${waitSeconds} seconds before resending`;
          setSubmitError(msg);
          toast.error(msg);
          setResendCooldown(waitSeconds);
        } else {
          const errorMessage =
            typeof data.error === "string" && data.error.trim()
              ? data.error
              : "Failed to resend code";
          setSubmitError(errorMessage);
          toast.error(errorMessage);
        }
        return;
      }

      toast.success(`New verification code sent to your email ${normalizedEmail}!`, {
        icon: <CheckCircle2 className="size-4" aria-hidden="true" />,
        duration: 4000,
      });

      setOtp("");
      setSubmitError("");
      setAttemptsRemaining(null);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      console.error("Error resending OTP:", error);
      if (!mountedRef.current) return;
      const message =
        error instanceof Error && error.message.includes("timed out")
          ? error.message
          : "Failed to resend code. Please try again.";
      setSubmitError(message);
      toast.error(message);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsResending(false);
      }
    }
  };

  const isBusy = isSendingInitial || isVerifying || isResending;

  return (
    <div className="auth-screen flex-col items-stretch justify-start">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-[3px] focus:ring-ring/50"
      >
        Skip to main content
      </a>

      <header className="mx-auto flex w-full max-w-md shrink-0 items-center justify-between pb-3 sm:pb-6">
        <BrandLogo size="sm" />
        <ThemeToggleButton variant="outline" className="bg-card/80 backdrop-blur" />
      </header>

      <main id="main-content" tabIndex={-1} className="my-auto flex w-full justify-center focus:outline-none">
        <Card className="w-full max-w-md gap-4 p-4 sm:gap-6 sm:p-7">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="self-start -ml-2 min-h-11 gap-2 [@media(pointer:fine)]:min-h-9"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back
          </Button>

          <div className="text-center">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 sm:size-14 [@media(max-height:500px)]:hidden">
              <Shield className="size-6 text-primary sm:size-7" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-semibold">Verify Your Account</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {hasEmail ? (
                <>
                  Enter the 6-digit code sent to
                  <br />
                  <strong className="break-all text-foreground">{normalizedEmail}</strong>
                </>
              ) : (
                "Start registration to receive a verification code"
              )}
            </p>
          </div>

          {!hasEmail && (
            <div>
              <Button asChild className="h-11 w-full">
                <a href={buildFullPath("/sign-up")}>Go to Sign Up</a>
              </Button>
            </div>
          )}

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
                disabled={!hasEmail || isBusy || verified}
              >
              <InputOTPGroup>
                <InputOTPSlot index={0} aria-invalid={Boolean(submitError) || undefined} />
                <InputOTPSlot index={1} aria-invalid={Boolean(submitError) || undefined} />
                <InputOTPSlot index={2} aria-invalid={Boolean(submitError) || undefined} />
              </InputOTPGroup>
              <InputOTPSeparator className="text-muted-foreground" />
              <InputOTPGroup>
                <InputOTPSlot index={3} aria-invalid={Boolean(submitError) || undefined} />
                <InputOTPSlot index={4} aria-invalid={Boolean(submitError) || undefined} />
                <InputOTPSlot index={5} aria-invalid={Boolean(submitError) || undefined} />
              </InputOTPGroup>
            </InputOTP>
          </div>

          {hasEmail && isSendingInitial && (
            <p role="status" aria-live="polite" className="text-center text-sm text-muted-foreground">
              Sending verification code…
            </p>
          )}

          {verified && (
            <p role="status" aria-live="polite" className="text-center text-sm text-success">
              Verification complete. Redirecting…
            </p>
          )}

          <Button
            type="submit"
            loading={isVerifying}
            className="h-11 w-full"
            size="lg"
            disabled={!hasEmail || isBusy || verified || otp.length !== OTP_LENGTH}
          >
            {verified ? "Verified!" : isVerifying ? "Verifying..." : "Verify OTP"}
          </Button>

          {attemptsRemaining !== null && attemptsRemaining < 5 && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground"
            >
              <AlertCircle className="size-4 shrink-0 text-warning" aria-hidden="true" />
              <span>
                <strong className="tabular-nums">{attemptsRemaining}</strong>{" "}
                {attemptsRemaining === 1 ? "attempt" : "attempts"} remaining
              </span>
            </div>
          )}

          {hasEmail && (
            <div className="space-y-3">
              <div className="text-center">
                <p className="text-sm text-muted-foreground">Didn't receive the code?</p>
              </div>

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
                  className="h-11 w-full"
                  onClick={handleResend}
                  disabled={!hasEmail || isBusy || verified || resendCooldown > 0}
                >
                  {isResending ? "Sending..." : "Resend OTP"}
                </Button>
              )}

              {hasEmail && !verified && !isSendingInitial && !isResending && resendCooldown === 0 && (
                <p role="status" aria-live="polite" className="text-center text-xs text-success">
                  <CheckCircle2 className="mr-1 inline size-3" aria-hidden="true" />
                  Ready to resend
                </p>
              )}
            </div>
          )}
        </form>
        </Card>
      </main>

      <footer className="mx-auto w-full max-w-md shrink-0 pt-5 text-center text-xs text-muted-foreground sm:pt-6">
        © {new Date().getFullYear()} TasksCare. All rights reserved.
      </footer>
    </div>
  );
}
