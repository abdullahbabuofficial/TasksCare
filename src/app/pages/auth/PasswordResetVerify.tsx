import { useState, useEffect, useRef } from "react";
import {
  KeyRound,
  ArrowLeft,
  Lock,
  CheckCircle2,
  Clock,
  AlertCircle,
} from "lucide-react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { BrandLogo } from "../../components/BrandLogo";
import { ThemeToggleButton } from "../../components/ThemeToggleButton";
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

const PASSWORD_MIN_LENGTH = 8;
const OTP_LENGTH = 6;
const INITIAL_RESEND_COOLDOWN = 60;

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
  const [resendCooldown, setResendCooldown] = useState(INITIAL_RESEND_COOLDOWN); // ForgotPassword already sent one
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
  const mountedRef = useRef(true);
  const otpContainerRef = useRef<HTMLDivElement>(null);
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const validatePassword = (value: string) => {
    if (!value) return "New password is required";
    if (value.length < PASSWORD_MIN_LENGTH) return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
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
      const msg = `Please enter the complete ${OTP_LENGTH}-digit code`;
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
          const fullMsg = `${errorMessage}. ${data.attemptsRemaining} attempts remaining.`;
          setSubmitError(fullMsg);
          toast.error(fullMsg);
        } else {
          setSubmitError(errorMessage);
          toast.error(errorMessage);
        }
        return;
      }

      toast.success("Code verified!", {
        icon: <CheckCircle2 className="size-4" aria-hidden="true" />,
      });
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
      toast.error(message);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsVerifying(false);
      }
    }
  };

  const handleResend = async () => {
    if (inFlightRef.current) return;

    if (resendCooldown > 0) {
      toast.error(`Please wait ${resendCooldown} seconds before resending`);
      return;
    }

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

      toast.success("New reset code sent!", {
        icon: <CheckCircle2 className="size-4" aria-hidden="true" />,
        duration: 4000,
      });
      setOtp("");
      setSubmitError("");
      setOtpAttemptsRemaining(null);
      setResendCooldown(INITIAL_RESEND_COOLDOWN);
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

  const handleResetPassword = async () => {
    if (inFlightRef.current) return;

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
      toast.error("Please fix the password issues before continuing");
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
            : "Failed to reset password";
        setSubmitError(errorMessage);
        toast.error(errorMessage);
        return;
      }

      onComplete();
    } catch (error) {
      console.error("Error resetting password:", error);
      if (!mountedRef.current) return;
      const message =
        error instanceof Error && error.message.includes("timed out")
          ? error.message
          : "Failed to reset password. Please try again.";
      setSubmitError(message);
      toast.error(message);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsResetting(false);
      }
    }
  };

  const content =
    step === "otp" ? (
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
            <KeyRound className="size-6 text-primary sm:size-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold">Enter Reset Code</h1>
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
              disabled={isVerifying || isResending}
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

          <Button
            type="submit"
            loading={isVerifying}
            className="h-11 w-full"
            size="lg"
            disabled={isVerifying || isResending || otp.length !== OTP_LENGTH}
          >
            {isVerifying ? "Verifying..." : "Verify Code"}
          </Button>

          {otpAttemptsRemaining !== null && otpAttemptsRemaining < 5 && (
            <div
              role="alert"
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
            <p className="text-center text-sm text-muted-foreground">Didn't receive the code?</p>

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
                disabled={isResending || isVerifying || resendCooldown > 0}
              >
                {isResending ? "Sending..." : "Resend Code"}
              </Button>
            )}

            {resendCooldown === 0 && !isResending && (
              <p role="status" aria-live="polite" className="text-center text-xs text-success">
                <CheckCircle2 className="mr-1 inline size-3" aria-hidden="true" />
                Ready to resend
              </p>
            )}
          </div>
        </form>
      </Card>
    ) : (
      <Card className="w-full max-w-md gap-4 p-4 sm:gap-6 sm:p-7">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setSubmitError("");
            setStep("otp");
          }}
          className="self-start -ml-2 min-h-11 gap-2 [@media(pointer:fine)]:min-h-9"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back
        </Button>

        <div className="text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 sm:size-14 [@media(max-height:500px)]:hidden">
            <Lock className="size-6 text-primary sm:size-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold">Set New Password</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Create a strong password for your account
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleResetPassword();
          }}
          noValidate
        >
          <fieldset disabled={isResetting} className="min-w-0 space-y-4">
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
              <Label htmlFor="new-password">New Password</Label>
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
                  onBlur={() => setPasswordError(validatePassword(newPassword))}
                  aria-invalid={Boolean(passwordError)}
                  aria-describedby={passwordError ? "new-password-error" : undefined}
                  className={`h-11 pl-10 ${passwordError ? "border-destructive" : ""}`}
                />
              </div>
              {passwordError && (
                <p id="new-password-error" role="alert" className="mt-1.5 text-xs text-destructive">
                  {passwordError}
                </p>
              )}
              <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                {[
                  { ok: newPassword.length >= PASSWORD_MIN_LENGTH, label: "8+ characters" },
                  { ok: /[A-Z]/.test(newPassword), label: "1 uppercase letter" },
                  { ok: /[a-z]/.test(newPassword), label: "1 lowercase letter" },
                  { ok: /\d/.test(newPassword), label: "1 number" },
                ].map((rule) => (
                  <li
                    key={rule.label}
                    className={`flex items-center gap-1.5 ${
                      rule.ok ? "text-success-text" : "text-muted-foreground"
                    }`}
                  >
                    <CheckCircle2
                      className={`size-3 shrink-0 ${rule.ok ? "opacity-100" : "opacity-40"}`}
                      aria-hidden="true"
                    />
                    <span>{rule.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <Label htmlFor="confirm-password">Confirm New Password</Label>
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
                  onBlur={() =>
                    setConfirmPasswordError(validateConfirmPassword(confirmPassword, newPassword))
                  }
                  aria-invalid={Boolean(confirmPasswordError)}
                  aria-describedby={confirmPasswordError ? "confirm-password-error" : undefined}
                  className={`h-11 pl-10 ${confirmPasswordError ? "border-destructive" : ""}`}
                />
              </div>
              {confirmPasswordError && (
                <p id="confirm-password-error" role="alert" className="mt-1.5 text-xs text-destructive">
                  {confirmPasswordError}
                </p>
              )}
              {confirmPassword &&
                !confirmPasswordError &&
                confirmPassword === newPassword && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs text-success-text">
                    <CheckCircle2 className="size-3" aria-hidden="true" /> Passwords match
                  </p>
                )}
            </div>

            <Button
              type="submit"
              loading={isResetting}
              className="h-11 w-full gap-2"
              size="lg"
            >
              {!isResetting && <Lock className="size-4" aria-hidden="true" />}
              {isResetting ? "Updating Password..." : "Reset Password"}
            </Button>
          </fieldset>
        </form>
      </Card>
    );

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
        {content}
      </main>

      <footer className="mx-auto w-full max-w-md shrink-0 pt-5 text-center text-xs text-muted-foreground sm:pt-6">
        © {new Date().getFullYear()} TasksCare. All rights reserved.
      </footer>
    </div>
  );
}
