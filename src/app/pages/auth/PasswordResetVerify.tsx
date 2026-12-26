import { useState, useEffect, useRef, useCallback } from "react";
import {
  KeyRound,
  ArrowLeft,
  Lock,
  CheckCircle2,
  Clock,
  AlertCircle,
} from "lucide-react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Button } from "../../components/ui/button";
import { AuthCardShell } from "../../components/AuthCardShell";
import {
  PASSWORD_MIN_LENGTH,
  PasswordRequirementsChecklist,
} from "../../components/PasswordRequirementsChecklist";
import { Label } from "../../components/ui/label";
import { PasswordInput } from "../../components/PasswordInput";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "../../components/ui/input-otp";
import { toast } from "sonner";
import { fetchJsonWithTimeout } from "@/lib/siteConfig";
import { authFetchHeaders, passwordResetAuthUrl } from "@/lib/supabase/config";

const OTP_LENGTH = 6;
const INITIAL_RESEND_COOLDOWN = 60;

function resetCooldownKey(email: string): string {
  return `tc_reset_resend_until:${email.toLowerCase()}`;
}

function readResetCooldown(email: string): number {
  if (typeof window === "undefined" || !email) return 0;
  try {
    const raw = window.sessionStorage.getItem(resetCooldownKey(email));
    if (!raw) return 0;
    const expiresAt = Number(raw);
    if (!Number.isFinite(expiresAt)) return 0;
    return Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
  } catch {
    return 0;
  }
}

function writeResetCooldown(email: string, seconds: number): void {
  if (typeof window === "undefined" || !email) return;
  try {
    if (seconds > 0) {
      window.sessionStorage.setItem(
        resetCooldownKey(email),
        String(Date.now() + seconds * 1000),
      );
    } else {
      window.sessionStorage.removeItem(resetCooldownKey(email));
    }
  } catch {
    // Ignore storage errors in private browsing / restricted contexts.
  }
}

interface PasswordResetVerifyProps {
  email: string;
  onBack: () => void;
  onComplete: () => void;
}

export function PasswordResetVerify({ email, onBack, onComplete }: PasswordResetVerifyProps) {
  const normalizedEmail = email.trim().toLowerCase();
  const [step, setStep] = useState<"otp" | "password">("otp");

  // OTP step state
  const [otp, setOtp] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(() => readResetCooldown(normalizedEmail));
  const [isResending, setIsResending] = useState(false);
  const [otpAttemptsRemaining, setOtpAttemptsRemaining] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState("");

  // Password step state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const [isResetting, setIsResetting] = useState(false);

  const inFlightRef = useRef(false);
  const hasAttemptedPasswordSubmitRef = useRef(false);
  const mountedRef = useRef(true);
  const otpContainerRef = useRef<HTMLDivElement>(null);
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);

  const focusOtpInput = useCallback(() => {
    window.requestAnimationFrame(() => {
      const input = otpContainerRef.current?.querySelector<HTMLInputElement>("input");
      input?.scrollIntoView({ block: "center" });
      input?.focus({ preventScroll: true });
    });
  }, []);

  const applyCooldown = useCallback(
    (seconds: number) => {
      const clamped = Math.max(0, Math.ceil(seconds));
      writeResetCooldown(normalizedEmail, clamped);
      setResendCooldown(clamped);
    },
    [normalizedEmail],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Move focus directly to #new-password when advancing from Step 2 -> Step 3.
  useEffect(() => {
    if (step !== "password") return;
    const rafId = window.requestAnimationFrame(() => {
      newPasswordRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [step]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => {
      const next = Math.max(0, resendCooldown - 1);
      setResendCooldown(next);
      if (next === 0) {
        writeResetCooldown(normalizedEmail, 0);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [normalizedEmail, resendCooldown]);

  const validatePassword = (value: string) => {
    if (!value) return "New password is required";
    if (value.length < PASSWORD_MIN_LENGTH)
      return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
    if (!/(?=.*[a-z])/.test(value)) return "Password must contain at least one lowercase letter";
    if (!/(?=.*[A-Z])/.test(value)) return "Password must contain at least one uppercase letter";
    if (!/(?=.*\d)/.test(value)) return "Password must contain at least one number";
    return "";
  };

  const validateConfirmPassword = (value: string, password: string) => {
    if (!value) return "Please confirm your new password";
    if (value !== password) return "Passwords do not match";
    return "";
  };

  const handleVerifyOtp = async (codeOverride?: string) => {
    if (inFlightRef.current) return;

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
        passwordResetAuthUrl("/auth/verify-otp"),
        {
          method: "POST",
          headers: { ...authFetchHeaders },
          body: JSON.stringify({ email: normalizedEmail, otp: code, purpose: "password-reset" }),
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
          setOtpAttemptsRemaining(data.attemptsRemaining);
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

      setSubmitError("");
      setOtpAttemptsRemaining(null);
      setStep("password");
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
    if (inFlightRef.current || resendCooldown > 0) return;

    inFlightRef.current = true;
    setIsResending(true);

    try {
      const { response, data } = await fetchJsonWithTimeout(
        passwordResetAuthUrl("/auth/resend-otp"),
        {
          method: "POST",
          headers: { ...authFetchHeaders },
          body: JSON.stringify({ email: normalizedEmail, purpose: "password-reset" }),
        },
      );

      if (!mountedRef.current) return;

      if (!response.ok) {
        if (typeof data.waitTime === "number" && data.waitTime > 0) {
          const waitSeconds = Math.ceil(data.waitTime);
          setSubmitError(`Please wait ${waitSeconds} seconds before resending.`);
          applyCooldown(waitSeconds);
        } else {
          const errorMessage =
            typeof data.error === "string" && data.error.trim()
              ? data.error
              : "Failed to resend reset code.";
          setSubmitError(errorMessage);
        }
        return;
      }

      toast.success("New reset code sent to your email", {
        icon: <CheckCircle2 className="size-4" aria-hidden="true" />,
        duration: 4000,
      });
      setOtp("");
      setSubmitError("");
      setOtpAttemptsRemaining(null);
      applyCooldown(INITIAL_RESEND_COOLDOWN);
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

  const handleResetPassword = async () => {
    if (inFlightRef.current) return;
    hasAttemptedPasswordSubmitRef.current = true;

    const nextPasswordError = validatePassword(newPassword);
    const nextConfirmPasswordError = validateConfirmPassword(confirmPassword, newPassword);

    setPasswordError(nextPasswordError);
    setConfirmPasswordError(nextConfirmPasswordError);

    if (nextPasswordError || nextConfirmPasswordError) {
      const target = nextPasswordError
        ? newPasswordRef.current
        : confirmPasswordRef.current;
      target?.scrollIntoView({ block: "center" });
      target?.focus({ preventScroll: true });
      return;
    }

    setSubmitError("");
    inFlightRef.current = true;
    setIsResetting(true);

    try {
      const { response, data } = await fetchJsonWithTimeout(
        passwordResetAuthUrl("/auth/reset-password"),
        {
          method: "POST",
          headers: { ...authFetchHeaders },
          body: JSON.stringify({ email: normalizedEmail, otp, newPassword }),
        },
      );

      if (!mountedRef.current) return;

      if (!response.ok) {
        const errorMessage =
          typeof data.error === "string" && data.error.trim()
            ? data.error
            : "Failed to reset password. Please try again.";
        setSubmitError(errorMessage);
        return;
      }

      writeResetCooldown(normalizedEmail, 0);
      onComplete();
    } catch (error) {
      console.error("Error resetting password:", error);
      if (!mountedRef.current) return;
      const message =
        error instanceof Error && error.message.includes("timed out")
          ? error.message
          : "Failed to reset password. Please try again.";
      setSubmitError(message);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsResetting(false);
      }
    }
  };

  if (step === "otp") {
    return (
      <AuthCardShell maxWidth="md" stepLabel="Step 2 of 3 · Verify code">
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

        <div className="text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 sm:size-14 [@media(max-height:500px)]:hidden">
            <KeyRound className="size-6 text-primary sm:size-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Enter reset code</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter the 6-digit code sent to{" "}
            <strong className="break-all text-foreground">{email}</strong>
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleVerifyOtp();
          }}
          noValidate
          className="space-y-5"
        >
          {submitError && (
            <div
              id="reset-otp-error"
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
                void handleVerifyOtp(value);
              }}
              enterKeyHint="go"
              pattern={REGEXP_ONLY_DIGITS}
              aria-label="6-digit reset verification code"
              aria-invalid={Boolean(submitError) || undefined}
              aria-describedby={submitError ? "reset-otp-error" : undefined}
              disabled={isVerifying || isResending}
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

          <Button
            type="submit"
            loading={isVerifying}
            className="h-11 w-full font-semibold"
            size="lg"
            disabled={isVerifying || isResending || otp.length !== OTP_LENGTH}
          >
            {isVerifying ? "Verifying…" : "Verify code"}
          </Button>

          {otpAttemptsRemaining !== null && otpAttemptsRemaining < 5 && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground"
            >
              <AlertCircle className="size-4 shrink-0 text-warning" aria-hidden="true" />
              <span>
                <strong className="tabular-nums">{otpAttemptsRemaining}</strong>{" "}
                {otpAttemptsRemaining === 1 ? "attempt" : "attempts"} remaining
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
                disabled={isResending || isVerifying || resendCooldown > 0}
              >
                {isResending ? "Sending…" : "Resend code"}
              </Button>
            )}
          </div>
        </form>
      </AuthCardShell>
    );
  }

  return (
    <AuthCardShell maxWidth="md" stepLabel="Step 3 of 3 · New password">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          setSubmitError("");
          onBack();
        }}
        className="-ml-2 self-start min-h-11 gap-2 [@media(pointer:fine)]:min-h-9"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Start over
      </Button>

      <div className="text-center">
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 sm:size-14 [@media(max-height:500px)]:hidden">
          <Lock className="size-6 text-primary sm:size-7" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Create a strong new password for your account.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleResetPassword();
        }}
        noValidate
      >
        <fieldset disabled={isResetting} className="m-0 min-w-0 space-y-4 border-0 p-0">
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive-text"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          <div>
            <Label htmlFor="new-password" className="text-sm font-medium">
              New password
            </Label>
            <div className="relative mt-2">
              <Lock
                className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <PasswordInput
                ref={newPasswordRef}
                id="new-password"
                name="password"
                autoComplete="new-password"
                enterKeyHint="next"
                placeholder="Create a new password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (submitError) setSubmitError("");
                  if (passwordError) setPasswordError(validatePassword(e.target.value));
                  if (confirmPasswordError && confirmPassword) {
                    setConfirmPasswordError(validateConfirmPassword(confirmPassword, e.target.value));
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    confirmPasswordRef.current?.focus();
                  }
                }}
                onBlur={() => {
                  if (newPassword || hasAttemptedPasswordSubmitRef.current) {
                    setPasswordError(validatePassword(newPassword));
                  }
                }}
                aria-required="true"
                aria-invalid={Boolean(passwordError)}
                aria-describedby={
                  passwordError
                    ? "new-password-error reset-password-requirements"
                    : "reset-password-requirements"
                }
                className={`h-11 pl-10 ${passwordError ? "border-destructive" : ""}`}
              />
            </div>
            {passwordError && (
              <p id="new-password-error" role="alert" className="mt-1.5 text-xs text-destructive-text">
                {passwordError}
              </p>
            )}
            <PasswordRequirementsChecklist
              id="reset-password-requirements"
              password={newPassword}
              showStrength
            />
          </div>

          <div>
            <Label htmlFor="confirm-password" className="text-sm font-medium">
              Confirm new password
            </Label>
            <div className="relative mt-2">
              <Lock
                className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <PasswordInput
                ref={confirmPasswordRef}
                id="confirm-password"
                name="confirmPassword"
                autoComplete="new-password"
                enterKeyHint="go"
                placeholder="Re-enter your new password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (submitError) setSubmitError("");
                  if (confirmPasswordError) {
                    setConfirmPasswordError(validateConfirmPassword(e.target.value, newPassword));
                  }
                }}
                onBlur={() => {
                  if (confirmPassword || hasAttemptedPasswordSubmitRef.current) {
                    setConfirmPasswordError(validateConfirmPassword(confirmPassword, newPassword));
                  }
                }}
                aria-required="true"
                aria-invalid={Boolean(confirmPasswordError)}
                aria-describedby={confirmPasswordError ? "confirm-password-error" : undefined}
                className={`h-11 pl-10 ${confirmPasswordError ? "border-destructive" : ""}`}
              />
            </div>
            {confirmPasswordError && (
              <p id="confirm-password-error" role="alert" className="mt-1.5 text-xs text-destructive-text">
                {confirmPasswordError}
              </p>
            )}
            {confirmPassword &&
              !confirmPasswordError &&
              confirmPassword === newPassword && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-success-text">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" /> Passwords match
                </p>
              )}
          </div>

          <Button
            type="submit"
            loading={isResetting}
            className="h-11 w-full gap-2 font-semibold"
            size="lg"
          >
            {!isResetting && <Lock className="size-4" aria-hidden="true" />}
            {isResetting ? "Updating password…" : "Reset password"}
          </Button>
        </fieldset>
      </form>
    </AuthCardShell>
  );
}
