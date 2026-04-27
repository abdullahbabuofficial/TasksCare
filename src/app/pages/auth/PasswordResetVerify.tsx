import { useState, useEffect } from "react";
import {
  KeyRound,
  ArrowLeft,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  Clock,
  AlertCircle,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "../../components/ui/input-otp";
import { toast } from "sonner";
import { edgeAuthUrl, authFetchHeaders } from "@/lib/supabase/config";

const PASSWORD_MIN_LENGTH = 8;
const OTP_LENGTH = 6;
const INITIAL_RESEND_COOLDOWN = 60;

interface PasswordResetVerifyProps {
  email: string;
  onBack: () => void;
  onComplete: () => void;
}

export function PasswordResetVerify({ email, onBack, onComplete }: PasswordResetVerifyProps) {
  const [step, setStep] = useState<"otp" | "password">("otp");

  // OTP step state
  const [otp, setOtp] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(INITIAL_RESEND_COOLDOWN); // ForgotPassword already sent one
  const [isResending, setIsResending] = useState(false);
  const [otpAttemptsRemaining, setOtpAttemptsRemaining] = useState<number | null>(null);

  // Password step state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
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

  const handleVerifyOtp = async () => {
    if (otp.length !== OTP_LENGTH) {
      toast.error(`Please enter the complete ${OTP_LENGTH}-digit code`);
      return;
    }

    setIsVerifying(true);

    try {
      const response = await fetch(edgeAuthUrl("/auth/verify-otp"), {
        method: "POST",
        headers: { ...authFetchHeaders },
        body: JSON.stringify({ email, otp, purpose: "password-reset" }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.attemptsRemaining !== undefined) {
          setOtpAttemptsRemaining(data.attemptsRemaining);
          toast.error(`${data.error}. ${data.attemptsRemaining} attempts remaining.`);
        } else {
          toast.error(data.error || "Invalid verification code");
        }
        return;
      }

      toast.success("Code verified!", { icon: <CheckCircle2 className="size-4" /> });
      setOtpAttemptsRemaining(null);
      setStep("password");
    } catch (error) {
      console.error("Error verifying OTP:", error);
      toast.error("Failed to verify code. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) {
      toast.error(`Please wait ${resendCooldown} seconds before resending`);
      return;
    }

    setIsResending(true);

    try {
      const response = await fetch(edgeAuthUrl("/auth/resend-otp"), {
        method: "POST",
        headers: { ...authFetchHeaders },
        body: JSON.stringify({ email, purpose: "password-reset" }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.waitTime) {
          toast.error(`Please wait ${data.waitTime} seconds before resending`);
          setResendCooldown(data.waitTime);
        } else {
          toast.error(data.error || "Failed to resend code");
        }
        return;
      }

      toast.success("New reset code sent!", {
        icon: <CheckCircle2 className="size-4" />,
        duration: 4000,
      });
      setOtp("");
      setOtpAttemptsRemaining(null);
      setResendCooldown(INITIAL_RESEND_COOLDOWN);
    } catch (error) {
      console.error("Error resending OTP:", error);
      toast.error("Failed to resend code. Please try again.");
    } finally {
      setIsResending(false);
    }
  };

  const handleResetPassword = async () => {
    const nextPasswordError = validatePassword(newPassword);
    const nextConfirmPasswordError = validateConfirmPassword(confirmPassword, newPassword);

    setPasswordError(nextPasswordError);
    setConfirmPasswordError(nextConfirmPasswordError);

    if (nextPasswordError || nextConfirmPasswordError) {
      toast.error("Please fix the password issues before continuing");
      return;
    }

    setIsResetting(true);

    try {
      const response = await fetch(edgeAuthUrl("/auth/reset-password"), {
        method: "POST",
        headers: { ...authFetchHeaders },
        body: JSON.stringify({ email, otp, newPassword }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.error || "Failed to reset password");
        return;
      }

      onComplete();
    } catch (error) {
      console.error("Error resetting password:", error);
      toast.error("Failed to reset password. Please try again.");
    } finally {
      setIsResetting(false);
    }
  };

  if (step === "otp") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/10 via-background to-secondary/10 p-4">
        <Card className="w-full max-w-md p-8">
          <Button variant="ghost" size="sm" onClick={onBack} className="mb-4 -ml-2 gap-2">
            <ArrowLeft className="size-4" />
            Back
          </Button>

          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-primary/10">
              <KeyRound className="size-8 text-primary" />
            </div>
            <h1 className="text-2xl font-semibold">Enter Reset Code</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Enter the 6-digit code sent to <strong>{email}</strong>
            </p>
          </div>

          <div className="space-y-6">
            <div className="flex justify-center">
              <InputOTP maxLength={6} value={otp} onChange={setOtp}>
                <InputOTPGroup>
                  <InputOTPSlot index={0} />
                  <InputOTPSlot index={1} />
                  <InputOTPSlot index={2} />
                </InputOTPGroup>
                <div className="mx-2 text-2xl text-muted-foreground">-</div>
                <InputOTPGroup>
                  <InputOTPSlot index={3} />
                  <InputOTPSlot index={4} />
                  <InputOTPSlot index={5} />
                </InputOTPGroup>
              </InputOTP>
            </div>

            <Button
              className="w-full"
              size="lg"
              onClick={handleVerifyOtp}
              disabled={otp.length !== OTP_LENGTH || isVerifying}
            >
              {isVerifying ? "Verifying..." : "Verify Code"}
            </Button>

            {otpAttemptsRemaining !== null && otpAttemptsRemaining < 5 && (
              <div className="flex items-center gap-2 rounded-lg border border-warning/20 bg-warning/10 p-3 text-sm">
                <AlertCircle className="size-4 shrink-0 text-warning" />
                <span className="text-warning">
                  <strong>{otpAttemptsRemaining}</strong>{" "}
                  {otpAttemptsRemaining === 1 ? "attempt" : "attempts"} remaining
                </span>
              </div>
            )}

            <div className="space-y-3">
              <p className="text-center text-sm text-muted-foreground">Didn't receive the code?</p>

              {resendCooldown > 0 ? (
                <div className="flex items-center justify-center gap-2 rounded-lg bg-muted/50 p-3 text-sm">
                  <Clock className="size-4 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    Resend available in <strong className="text-foreground">{resendCooldown}s</strong>
                  </span>
                </div>
              ) : (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={handleResend}
                  disabled={isResending}
                >
                  {isResending ? "Sending..." : "Resend Code"}
                </Button>
              )}

              {resendCooldown === 0 && !isResending && (
                <p className="text-center text-xs text-success">
                  <CheckCircle2 className="mr-1 inline size-3" />
                  Ready to resend
                </p>
              )}
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/10 via-background to-secondary/10 p-4">
      <Card className="w-full max-w-md p-8">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-primary/10">
            <Lock className="size-8 text-primary" />
          </div>
          <h1 className="text-2xl font-semibold">Set New Password</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Create a strong password for your account
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <Label htmlFor="new-password">New Password</Label>
            <div className="relative mt-2">
              <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="new-password"
                type={showPassword ? "text" : "password"}
                placeholder="Create a new password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (passwordError) setPasswordError(validatePassword(e.target.value));
                  if (confirmPasswordError && confirmPassword) {
                    setConfirmPasswordError(validateConfirmPassword(confirmPassword, e.target.value));
                  }
                }}
                onBlur={() => setPasswordError(validatePassword(newPassword))}
                className={`pl-10 pr-10 ${passwordError ? "border-destructive" : ""}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {passwordError && <p className="mt-1 text-xs text-destructive">{passwordError}</p>}
          </div>

          <div>
            <Label htmlFor="confirm-password">Confirm New Password</Label>
            <div className="relative mt-2">
              <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                placeholder="Re-enter your new password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (confirmPasswordError) {
                    setConfirmPasswordError(validateConfirmPassword(e.target.value, newPassword));
                  }
                }}
                onBlur={() =>
                  setConfirmPasswordError(validateConfirmPassword(confirmPassword, newPassword))
                }
                className={`pl-10 pr-10 ${confirmPasswordError ? "border-destructive" : ""}`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showConfirmPassword ? "Hide password confirmation" : "Show password confirmation"}
              >
                {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {confirmPasswordError && (
              <p className="mt-1 text-xs text-destructive">{confirmPasswordError}</p>
            )}
          </div>

          <Button
            className="w-full gap-2"
            size="lg"
            onClick={handleResetPassword}
            disabled={isResetting}
          >
            <Lock className="size-4" />
            {isResetting ? "Updating Password..." : "Reset Password"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
