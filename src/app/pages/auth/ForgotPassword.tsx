import { useState } from "react";
import { Mail, ArrowLeft, Send, CheckCircle2 } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "sonner";
import { authFetchHeaders, passwordResetAuthUrl } from "@/lib/supabase/config";
import { isValidEmail } from "@/lib/validators";

interface ForgotPasswordProps {
  onBack?: () => void;
  onSent?: (email: string) => void;
}

export function ForgotPassword({ onBack, onSent }: ForgotPasswordProps) {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async () => {
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setEmailError("Email is required");
      return;
    }
    if (!isValidEmail(normalizedEmail)) {
      setEmailError("Please enter a valid email address");
      return;
    }

    setEmailError("");
    setEmail(normalizedEmail);
    setIsSending(true);

    try {
      const response = await fetch(passwordResetAuthUrl("/auth/send-otp"), {
        method: "POST",
        headers: { ...authFetchHeaders },
        body: JSON.stringify({ email: normalizedEmail, purpose: "password-reset" }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.error || "Failed to send reset code");
        return;
      }

      toast.success("Password reset code sent to your email!", {
        icon: <CheckCircle2 className="size-4" />,
        duration: 4000,
      });

      onSent?.(normalizedEmail);
    } catch (error) {
      console.error("Error sending password reset:", error);
      toast.error("Failed to send reset code. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="auth-screen">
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
            Enter your email to receive a password reset code
          </p>
        </div>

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
                className={`pl-10 ${emailError ? "border-destructive" : ""}`}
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
            {isSending ? "Sending..." : "Send Reset Code"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
