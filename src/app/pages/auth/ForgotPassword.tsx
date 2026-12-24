import { useEffect, useRef, useState } from "react";
import { Mail, ArrowLeft, Send, CheckCircle2, AlertCircle } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { BrandLogo } from "../../components/BrandLogo";
import { ThemeToggleButton } from "../../components/ThemeToggleButton";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "sonner";
import { fetchJsonWithTimeout } from "@/lib/siteConfig";
import { authFetchHeaders, passwordResetAuthUrl } from "@/lib/supabase/config";
import { isValidEmail } from "@/lib/validators";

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
            : "Failed to send reset code";
        setSubmitError(errorMessage);
        toast.error(errorMessage);
        return;
      }

      toast.success("Password reset code sent to your email!", {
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
      toast.error(message);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsLoading(false);
      }
    }
  };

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
            Back to Login
          </Button>

          <div className="text-center">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 sm:size-14 [@media(max-height:500px)]:hidden">
              <Mail className="size-6 text-primary sm:size-7" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-semibold">Forgot Password?</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Enter your email to receive a password reset code
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmit();
            }}
            noValidate
          >
            <fieldset disabled={isLoading} className="min-w-0 space-y-4">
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
                <Label htmlFor="email">Email Address</Label>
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
                    aria-invalid={Boolean(emailError)}
                    aria-describedby={emailError ? "forgot-email-error" : undefined}
                    className={`h-11 pl-10 ${emailError ? "border-destructive" : ""}`}
                  />
                </div>
                {emailError && (
                  <p id="forgot-email-error" role="alert" className="mt-1.5 text-xs text-destructive">
                    {emailError}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                loading={isLoading}
                className="h-11 w-full gap-2"
                size="lg"
              >
                {!isLoading && <Send className="size-4" aria-hidden="true" />}
                {isLoading ? "Sending..." : "Send Reset Code"}
              </Button>
            </fieldset>
          </form>
        </Card>
      </main>

      <footer className="mx-auto w-full max-w-md shrink-0 pt-5 text-center text-xs text-muted-foreground sm:pt-6">
        © {new Date().getFullYear()} TasksCare. All rights reserved.
      </footer>
    </div>
  );
}
