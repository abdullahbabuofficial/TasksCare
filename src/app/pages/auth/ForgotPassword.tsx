import { useState, useEffect } from "react";
import { Mail, ArrowLeft, Send, Clock, CheckCircle2, Shield, Lock, Eye, EyeOff } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "../../components/ui/input-otp";
import { toast } from "sonner";
import { edgeAuthUrl, authFetchHeaders } from "@/lib/supabase/config";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 8;

interface ForgotPasswordProps {
  onBack?: () => void;
  onSent?: () => void;
}

export function ForgotPassword({ onBack, onSent }: ForgotPasswordProps) {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [isSent, setIsSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);
  const [isResetting, setIsResetting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Countdown timer
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  const validatePassword = (value: string) => {
    if (!value) {
      return "New password is required";
    }
    if (value.length < PASSWORD_MIN_LENGTH) {
      return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
    }
    if (!/(?=.*[a-z])/.test(value)) {
      return "Password must contain at least one lowercase letter";
    }
    if (!/(?=.*[A-Z])/.test(value)) {
      return "Password must contain at least one uppercase letter";
    }
    if (!/(?=.*\d)/.test(value)) {
      return "Password must contain at least one number";
    }
    return "";
  };

  const validateConfirmPassword = (value: string, password: string) => {
    if (!value) {
      return "Please confirm your new password";
    }
    if (value !== password) {
      return "Passwords do not match";
    }
    return "";
  };

  const handleSubmit = async () => {
    if (!email) {
      setEmailError("Email is required");
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      setEmailError("Please enter a valid email address");
      return;
    }

    setEmailError("");
    setIsSending(true);

    try {
      const response = await fetch(edgeAuthUrl("/auth/send-otp"), {
        method: "POST",
        headers: { ...authFetchHeaders },
        body: JSON.stringify({ email, purpose: "password-reset" }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.error || "Failed to send reset code");
        return;
      }

      setIsSent(true);
      setResendCooldown(60); // Set 60 second cooldown
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordError("");
      setConfirmPasswordError("");
      setAttemptsRemaining(null);

      toast.success("Password reset code sent to your email!", {
        icon: <CheckCircle2 className="size-4" />,
        duration: 4000,
      });
    } catch (error) {
      console.error("Error sending password reset:", error);
      toast.error("Failed to send reset code. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) {
      toast.error(`Please wait ${resendCooldown} seconds before resending`);
      return;
    }

    setIsSending(true);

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

      toast.success("New password reset code sent!", {
        icon: <CheckCircle2 className="size-4" />,
        duration: 4000,
      });

      setResendCooldown(60); // Reset 60 second cooldown
      setOtp("");
      setAttemptsRemaining(null);
    } catch (error) {
      console.error("Error resending password reset:", error);
      toast.error("Failed to resend code. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  const handleResetPassword = async () => {
    const nextPasswordError = validatePassword(newPassword);
    const nextConfirmPasswordError = validateConfirmPassword(confirmPassword, newPassword);

    setPasswordError(nextPasswordError);
    setConfirmPasswordError(nextConfirmPasswordError);

    if (otp.length !== 6) {
      toast.error("Please enter the complete 6-digit reset code");
      return;
    }

    if (nextPasswordError || nextConfirmPasswordError) {
      toast.error("Please fix the password issues before continuing");
      return;
    }

    setIsResetting(true);

    try {
      const response = await fetch(edgeAuthUrl("/auth/reset-password"), {
        method: "POST",
        headers: { ...authFetchHeaders },
        body: JSON.stringify({
          email,
          otp,
          newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.attemptsRemaining !== undefined) {
          setAttemptsRemaining(data.attemptsRemaining);
          toast.error(`${data.error}. ${data.attemptsRemaining} attempts remaining.`);
        } else {
          toast.error(data.error || "Failed to reset password");
        }
        return;
      }

      toast.success("Password updated successfully. Please sign in with your new password.", {
        icon: <CheckCircle2 className="size-4" />,
        duration: 5000,
      });

      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setAttemptsRemaining(null);
      onSent?.();
    } catch (error) {
      console.error("Error resetting password:", error);
      toast.error("Failed to reset password. Please try again.");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/10 via-background to-secondary/10 p-4">
      <Card className="w-full max-w-md p-8">
        <Button variant="ghost" size="sm" onClick={onBack} className="mb-4 -ml-2 gap-2">
          <ArrowLeft className="size-4" />
          Back to Login
        </Button>

        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-primary/10">
            <Mail className="size-8 text-primary" />
          </div>
          <h1 className="text-2xl font-semibold">Forgot Password?</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {isSent
              ? "Enter the reset code from your email and choose a new password"
              : "Enter your email to receive a password reset code"}
          </p>
        </div>

        {!isSent ? (
          <div className="space-y-4">
            <div>
              <Label htmlFor="email">Email Address</Label>
              <div className="relative mt-2">
                <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setEmailError("");
                  }}
                  className="pl-10"
                />
              </div>
              {emailError && (
                <p className="mt-1 text-xs text-destructive">{emailError}</p>
              )}
            </div>

            <Button
              className="w-full gap-2"
              size="lg"
              onClick={handleSubmit}
              disabled={isSending}
            >
              <Send className="size-4" />
              {isSending ? "Sending..." : "Send Reset Link"}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg bg-success/10 p-4 text-center">
              <CheckCircle2 className="size-8 text-success mx-auto mb-2" />
              <p className="text-sm text-success">
                We've sent a password reset code to <strong>{email}</strong>
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <Label>Reset Code</Label>
                <div className="mt-3 flex justify-center">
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
              </div>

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
                      if (passwordError) {
                        setPasswordError(validatePassword(e.target.value));
                      }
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
                  <Shield className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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
                    onBlur={() => setConfirmPasswordError(validateConfirmPassword(confirmPassword, newPassword))}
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
                {confirmPasswordError && <p className="mt-1 text-xs text-destructive">{confirmPasswordError}</p>}
              </div>

              {attemptsRemaining !== null && attemptsRemaining < 5 && (
                <div className="rounded-lg border border-warning/20 bg-warning/10 p-3 text-center text-sm text-warning">
                  <strong>{attemptsRemaining}</strong> {attemptsRemaining === 1 ? "attempt" : "attempts"} remaining
                </div>
              )}

              <Button
                className="w-full gap-2"
                size="lg"
                onClick={handleResetPassword}
                disabled={isResetting || isSending}
              >
                <Lock className="size-4" />
                {isResetting ? "Updating Password..." : "Reset Password"}
              </Button>

              <p className="text-center text-sm text-muted-foreground">
                Didn't receive the email?
              </p>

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
                  disabled={isSending}
                >
                  {isSending ? "Sending..." : "Resend Reset Link"}
                </Button>
              )}

              {resendCooldown === 0 && !isSending && (
                <p className="text-center text-xs text-success">
                  <CheckCircle2 className="inline size-3 mr-1" />
                  Ready to resend
                </p>
              )}

              <p className="text-center text-xs text-muted-foreground">
                Or{" "}
                <button
                  onClick={() => {
                    setIsSent(false);
                    setResendCooldown(0);
                    setOtp("");
                    setNewPassword("");
                    setConfirmPassword("");
                    setPasswordError("");
                    setConfirmPasswordError("");
                    setAttemptsRemaining(null);
                  }}
                  className="text-primary hover:underline"
                >
                  try a different email
                </button>
              </p>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
