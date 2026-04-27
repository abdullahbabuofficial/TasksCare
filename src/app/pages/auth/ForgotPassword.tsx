import { useState, useEffect } from "react";
import { Mail, ArrowLeft, Send, Clock, CheckCircle2 } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "sonner";
import { edgeAuthUrl, authFetchHeaders } from "@/lib/supabase/config";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

  // Countdown timer
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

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
    } catch (error) {
      console.error("Error resending password reset:", error);
      toast.error("Failed to resend code. Please try again.");
    } finally {
      setIsSending(false);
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
              ? "Check your email for reset instructions"
              : "Enter your email to receive a password reset link"}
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
                We've sent a password reset link to <strong>{email}</strong>
              </p>
            </div>

            <div className="space-y-3">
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
