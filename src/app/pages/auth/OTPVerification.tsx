import { useState, useEffect, useCallback } from "react";
import { Shield, ArrowLeft, Clock, CheckCircle2, AlertCircle } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "../../components/ui/input-otp";
import { toast } from "sonner";
import { edgeAuthUrl, authFetchHeaders } from "@/lib/supabase/config";

interface OTPVerificationProps {
  phone?: string;
  email?: string;
  purpose?: "verification" | "password-reset";
  onBack?: () => void;
  onVerified?: () => void;
}

export function OTPVerification({ phone, email, purpose = "verification", onBack, onVerified }: OTPVerificationProps) {
  const [otp, setOtp] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);
  const hasTarget = Boolean(email || phone);
  const targetLabel = email ? email : phone;

  // Countdown timer
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  const sendInitialOTP = useCallback(async () => {
    if (!email) return;
    try {
      const response = await fetch(edgeAuthUrl("/auth/send-otp"), {
        method: "POST",
        headers: { ...authFetchHeaders },
        body: JSON.stringify({ email, purpose }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.error || "Failed to send OTP");
        return;
      }

      setResendCooldown(60); // Start 60 second cooldown
      toast.success("Verification code sent to your email");
    } catch (error) {
      console.error("Error sending initial OTP:", error);
      toast.error("Failed to send verification code");
    }
  }, [email, purpose]);

  useEffect(() => {
    void sendInitialOTP();
  }, [sendInitialOTP]);

  const handleVerify = async () => {
    if (!email) {
      toast.error("Please start registration again to receive a verification code");
      return;
    }

    if (otp.length !== 6) {
      toast.error("Please enter complete 6-digit code");
      return;
    }

    setIsVerifying(true);

    try {
      const response = await fetch(edgeAuthUrl("/auth/verify-otp"), {
        method: "POST",
        headers: { ...authFetchHeaders },
        body: JSON.stringify({ email, otp, purpose }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.attemptsRemaining !== undefined) {
          setAttemptsRemaining(data.attemptsRemaining);
          toast.error(`${data.error}. ${data.attemptsRemaining} attempts remaining.`);
        } else {
          toast.error(data.error || "Invalid verification code");
        }
        return;
      }

      toast.success("Verification successful!", {
        icon: <CheckCircle2 className="size-4" />,
      });

      // Small delay for better UX
      setTimeout(() => {
        onVerified?.();
      }, 500);

    } catch (error) {
      console.error("Error verifying OTP:", error);
      toast.error("Failed to verify code. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!email) {
      toast.error("Please start registration again to receive a verification code");
      return;
    }

    if (resendCooldown > 0) {
      toast.error(`Please wait ${resendCooldown} seconds before resending`);
      return;
    }

    setIsResending(true);

    try {
      const response = await fetch(edgeAuthUrl("/auth/resend-otp"), {
        method: "POST",
        headers: { ...authFetchHeaders },
        body: JSON.stringify({ email, purpose }),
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

      const target = email ? `email ${email}` : `phone ${phone}`;
      toast.success(`New verification code sent to your ${target}!`, {
        icon: <CheckCircle2 className="size-4" />,
        duration: 4000,
      });

      setOtp("");
      setAttemptsRemaining(null);
      setResendCooldown(60); // Reset 60 second cooldown

    } catch (error) {
      console.error("Error resending OTP:", error);
      toast.error("Failed to resend code. Please try again.");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="auth-screen">
      <Card className="w-full max-w-md p-8">
        <Button variant="ghost" size="sm" onClick={onBack} className="mb-4 -ml-2 gap-2">
          <ArrowLeft className="size-4" />
          Back
        </Button>

        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-dark">
            <Shield className="size-8 text-white" />
          </div>
          <h1 className="text-2xl font-semibold">Verify Your Account</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {hasTarget ? (
              <>
                Enter the 6-digit code sent to
                <br />
                <strong>{targetLabel}</strong>
              </>
            ) : (
              "Start registration to receive a verification code"
            )}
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
            onClick={handleVerify}
            disabled={!hasTarget || otp.length !== 6 || isVerifying}
          >
            {isVerifying ? "Verifying..." : "Verify OTP"}
          </Button>

          {attemptsRemaining !== null && attemptsRemaining < 5 && (
            <div className="flex items-center gap-2 rounded-lg bg-warning/10 p-3 text-sm border border-warning/20">
              <AlertCircle className="size-4 text-warning flex-shrink-0" />
              <span className="text-warning">
                <strong>{attemptsRemaining}</strong> {attemptsRemaining === 1 ? "attempt" : "attempts"} remaining
              </span>
            </div>
          )}

          <div className="space-y-3">
            <div className="text-center">
              <p className="text-sm text-muted-foreground">
                Didn't receive the code?
              </p>
            </div>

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
                disabled={!hasTarget || isResending}
              >
                {isResending ? "Sending..." : "Resend OTP"}
              </Button>
            )}

            {resendCooldown === 0 && !isResending && (
              <p className="text-center text-xs text-success">
                <CheckCircle2 className="inline size-3 mr-1" />
                Ready to resend
              </p>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
