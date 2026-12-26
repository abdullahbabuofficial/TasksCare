import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Mail, Lock, ArrowRight, AlertCircle } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Checkbox } from "../../components/ui/checkbox";
import { AuthLayout } from "../../components/AuthLayout";
import { navigateToPublicPath } from "../../components/AuthCardShell";
import { GoogleSignInButton } from "../../components/GoogleSignInButton";
import { PasswordInput } from "@/app/components/PasswordInput";
import { toast } from "sonner";
import {
  getRememberMePreference,
  getSupabaseBrowserClient,
  setRememberMePreference,
} from "@/lib/api/supabaseClient";
import { isValidEmail } from "@/lib/validators";
import { buildFullPath } from "@/lib/spaRouteMeta";
import { isAdminSubdomain } from "@/lib/siteUrl";
import { isNativeApp } from "@/lib/nativePlatform";

interface LoginProps {
  onLogin?: () => void;
  onNavigateToRegister?: () => void;
  onNavigateToForgotPassword?: () => void;
  hideRegister?: boolean;
  hideForgotPassword?: boolean;
  hideGoogleSignIn?: boolean;
  registrationEnabled?: boolean;
  eyebrow?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  title?: string;
  subtitle?: string;
}

export function Login({
  onLogin,
  onNavigateToRegister,
  onNavigateToForgotPassword,
  hideRegister = false,
  hideForgotPassword = false,
  hideGoogleSignIn = false,
  registrationEnabled,
  eyebrow = "Welcome",
  heroTitle = "Work Smart. Earn More. Grow Without Limits.",
  heroSubtitle = "Join a trusted platform where freelancers complete simple tasks, earn real rewards, and build a steady income stream — all in one place.",
  title = "Welcome back",
  subtitle = "Sign in to keep earning on TasksCare.",
}: LoginProps) {
  const shouldReduceMotion = useReducedMotion();
  const [rememberMe, setRememberMe] = useState<boolean>(() => getRememberMePreference());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isSuspendedError, setIsSuspendedError] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const inFlightRef = useRef(false);
  const hasAttemptedSubmitRef = useRef(false);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const submitErrorRef = useRef<HTMLDivElement>(null);

  const canLinkSupport = !isAdminSubdomain() && !isNativeApp();

  useEffect(() => {
    if (!submitError) return;
    const rafId = window.requestAnimationFrame(() => {
      submitErrorRef.current?.scrollIntoView({ block: "center" });
      submitErrorRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [submitError]);

  const validateEmail = (value: string) => {
    if (!value.trim()) {
      setEmailError("Email is required");
      return false;
    }
    if (!isValidEmail(value)) {
      setEmailError("Please enter a valid email address");
      return false;
    }
    setEmailError("");
    return true;
  };

  const validatePassword = (value: string) => {
    if (!value) {
      setPasswordError("Password is required");
      return false;
    }
    setPasswordError("");
    return true;
  };

  const handleLogin = async () => {
    if (inFlightRef.current) return;
    hasAttemptedSubmitRef.current = true;

    const isEmailValid = validateEmail(email);
    const isPasswordValid = validatePassword(password);

    if (!isEmailValid || !isPasswordValid) {
      const target = !isEmailValid ? emailInputRef.current : passwordInputRef.current;
      target?.scrollIntoView({ block: "center" });
      target?.focus({ preventScroll: true });
      return;
    }

    const normalizedEmail = email.trim();
    setSubmitError("");
    setIsSuspendedError(false);
    inFlightRef.current = true;
    setIsLoading(true);

    try {
      setRememberMePreference(rememberMe);
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error) {
        setSubmitError(error.message || "Unable to sign in with those credentials.");
        return;
      }

      const userId = data.user?.id ?? data.session?.user.id;
      if (userId) {
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("status")
          .eq("id", userId)
          .maybeSingle();

        if (profileError || !profile) {
          if (profileError) {
            console.error("Error verifying account status:", profileError);
          }
          await supabase.auth.signOut().catch(() => undefined);
          setSubmitError("Unable to verify your account status. Please try again.");
          return;
        }

        if (profile.status === "suspended") {
          await supabase.auth.signOut().catch(() => undefined);
          setIsSuspendedError(true);
          setSubmitError("Your account has been suspended.");
          return;
        }
      }

      toast.success("Signed in successfully");
      setEmail("");
      setPassword("");
      setSubmitError("");
      setIsSuspendedError(false);
      onLogin?.();
    } catch (error) {
      console.error("Error signing in:", error);
      setSubmitError("Failed to sign in. Please try again.");
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
    }
  };

  const showSignUpsPausedNote =
    registrationEnabled === false || (hideRegister && !hideForgotPassword);

  return (
    <AuthLayout
      eyebrow={eyebrow}
      heroTitle={heroTitle}
      heroSubtitle={heroSubtitle}
    >
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
      </motion.div>

      <motion.form
        initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        onSubmit={(e) => {
          e.preventDefault();
          void handleLogin();
        }}
        noValidate
        className="mt-6 flex flex-col gap-4"
      >
        {!hideGoogleSignIn && (
          <GoogleSignInButton
            label="Continue with Google"
            dividerPosition="bottom"
            disabled={isLoading}
          />
        )}

        {submitError && (
          <div
            ref={submitErrorRef}
            tabIndex={-1}
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive-text focus:outline-none focus:ring-2 focus:ring-destructive/40"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p>{submitError}</p>
              {isSuspendedError && canLinkSupport && (
                <a
                  href={buildFullPath("/contact")}
                  onClick={(e) => navigateToPublicPath(e, "/contact")}
                  className="inline-flex min-h-9 items-center font-semibold underline underline-offset-4 hover:opacity-90 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  Contact support
                </a>
              )}
            </div>
          </div>
        )}

        <fieldset disabled={isLoading} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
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
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                placeholder="you@example.com"
                value={email}
                aria-required="true"
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? "login-email-error" : undefined}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (submitError) {
                    setSubmitError("");
                    setIsSuspendedError(false);
                  }
                  if (emailError) validateEmail(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    passwordInputRef.current?.focus();
                  }
                }}
                onBlur={() => {
                  if (email.trim() || hasAttemptedSubmitRef.current) {
                    validateEmail(email);
                  }
                }}
                className={`h-11 pl-10 ${emailError ? "border-destructive" : ""}`}
              />
            </div>
            {emailError && (
              <p id="login-email-error" role="alert" className="mt-1.5 text-xs text-destructive-text">
                {emailError}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="password" className="text-sm font-medium">
              Password
            </Label>
            <div className="relative mt-2">
              <Lock
                className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <PasswordInput
                ref={passwordInputRef}
                id="password"
                name="password"
                autoComplete="current-password"
                enterKeyHint="go"
                placeholder="••••••••"
                value={password}
                aria-required="true"
                aria-invalid={Boolean(passwordError)}
                aria-describedby={passwordError ? "login-password-error" : undefined}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (submitError) {
                    setSubmitError("");
                    setIsSuspendedError(false);
                  }
                  if (passwordError) validatePassword(e.target.value);
                }}
                onBlur={() => {
                  if (password || hasAttemptedSubmitRef.current) {
                    validatePassword(password);
                  }
                }}
                className={`h-11 pl-10 ${passwordError ? "border-destructive" : ""}`}
              />
            </div>
            {passwordError && (
              <p id="login-password-error" role="alert" className="mt-1.5 text-xs text-destructive-text">
                {passwordError}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <label
              id="remember-label"
              htmlFor="remember"
              className="inline-flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-sm text-muted-foreground [@media(pointer:fine)]:min-h-9"
            >
              <Checkbox
                id="remember"
                aria-labelledby="remember-label"
                checked={rememberMe}
                onCheckedChange={(v) => setRememberMe(v === true)}
              />
              <span>Keep me signed in</span>
            </label>

            {!hideForgotPassword && (
              <Button
                type="button"
                variant="link"
                className="inline-flex h-auto min-h-11 items-center px-1 text-xs font-medium [@media(pointer:fine)]:min-h-9"
                disabled={isLoading}
                onClick={() => onNavigateToForgotPassword?.()}
              >
                Forgot password?
              </Button>
            )}
          </div>

          <Button
            className="group h-11 w-full gap-2 text-sm font-semibold"
            type="submit"
            size="lg"
            loading={isLoading}
          >
            {isLoading ? (
              "Signing in…"
            ) : (
              <>
                Sign in
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </>
            )}
          </Button>
        </fieldset>

        {hideRegister ? (
          showSignUpsPausedNote && (
            <p className="pt-1 text-center text-xs text-muted-foreground">
              Existing accounts only — new sign-ups are paused.
            </p>
          )
        ) : (
          <p className="pt-1 text-center text-sm text-muted-foreground">
            New to TasksCare?{" "}
            <Button
              type="button"
              variant="link"
              className="inline-flex h-auto min-h-11 items-center px-1.5 text-sm font-semibold [@media(pointer:fine)]:min-h-9"
              disabled={isLoading}
              onClick={() => onNavigateToRegister?.()}
            >
              Create an account
            </Button>
          </p>
        )}
      </motion.form>
    </AuthLayout>
  );
}
