import { useEffect, useRef, useState } from "react";
import { Mail, ArrowLeft, Send, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "../../components/ui/button";
import { AuthCardShell } from "../../components/AuthCardShell";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "sonner";
import { fetchJsonWithTimeout } from "@/lib/siteConfig";
import { authFetchHeaders, passwordResetAuthUrl } from "@/lib/supabase/config";
import { isValidEmail } from "@/lib/validators";

const INITIAL_RESEND_COOLDOWN_SECONDS = 60;

interface ForgotPasswordProps {
  onBack?: () => void;
  onSent?: (email: string) => void;
}

export function ForgotPassword({ onBack, onSent }: ForgotPasswordProps) {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleSubmit = async () => {
    if (inFlightRef.current) return;

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setEmailError("Email is required");
      emailInputRef.current?.scrollIntoView({ block: "center" });
      emailInputRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!isValidEmail(normalizedEmail)) {
      setEmailError("Please enter a valid email address");
      emailInputRef.current?.scrollIntoView({ block: "center" });
      emailInputRef.current?.focus({ preventScroll: true });
      return;
    }

    setEmailError("");
    setSubmitError("");
    setEmail(normalizedEmail);
    inFlightRef.current = true;
    setIsLoading(true);

    try {
      const { response, data } = await fetchJsonWithTimeout(
        passwordResetAuthUrl("/auth/send-otp"),
        {
          method: "POST",
          headers: { ...authFetchHeaders },
          body: JSON.stringify({ email: normalizedEmail, purpose: "password-reset" }),
        },
      );

      if (!mountedRef.current) return;

      if (!response.ok) {
        const errorMessage =
          typeof data.error === "string" && data.error.trim()
            ? data.error
            : "Failed to send reset code. Please try again.";
        setSubmitError(errorMessage);
        return;
      }

      try {
        window.sessionStorage.setItem(
          `tc_reset_resend_until:${normalizedEmail}`,
          String(Date.now() + INITIAL_RESEND_COOLDOWN_SECONDS * 1000),
        );
      } catch {
        // Ignore storage errors in restricted contexts.
      }

      toast.success("Password reset code sent to your email", {
        icon: <CheckCircle2 className="size-4" aria-hidden="true" />,
        duration: 4000,
      });

      onSent?.(normalizedEmail);
    } catch (error) {
      console.error("Error sending password reset:", error);
      if (!mountedRef.current) return;
      const message =
        error instanceof Error && error.message.includes("timed out")
          ? error.message
          : "Failed to send reset code. Please try again.";
      setSubmitError(message);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsLoading(false);
      }
    }
  };

  return (
    <AuthCardShell maxWidth="md" stepLabel="Step 1 of 3 · Email">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onBack}
        className="-ml-2 self-start min-h-11 gap-2 [@media(pointer:fine)]:min-h-9"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to sign in
      </Button>

      <div className="text-center">
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 sm:size-14 [@media(max-height:500px)]:hidden">
          <Mail className="size-6 text-primary sm:size-7" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Forgot password?</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter your email to receive a 6-digit password reset code.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
        noValidate
      >
        <fieldset disabled={isLoading} className="m-0 min-w-0 space-y-4 border-0 p-0">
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
            <Label htmlFor="email" className="text-sm font-medium">
              Email address
            </Label>
            <div className="relative mt-2">
              <Mail
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                ref={emailInputRef}
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="send"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError("");
                  if (submitError) setSubmitError("");
                }}
                aria-required="true"
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? "forgot-email-error" : undefined}
                className={`h-11 pl-10 ${emailError ? "border-destructive" : ""}`}
              />
            </div>
            {emailError && (
              <p id="forgot-email-error" role="alert" className="mt-1.5 text-xs text-destructive-text">
                {emailError}
              </p>
            )}
          </div>

          <Button
            type="submit"
            loading={isLoading}
            className="h-11 w-full gap-2 font-semibold"
            size="lg"
          >
            {!isLoading && <Send className="size-4" aria-hidden="true" />}
            {isLoading ? "Sending…" : "Send reset code"}
          </Button>
        </fieldset>
      </form>
    </AuthCardShell>
  );
}
