import { useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Mail, Lock, ArrowRight, AlertCircle } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Checkbox } from "../../components/ui/checkbox";
import { AuthLayout } from "../../components/AuthLayout";
import { GoogleSignInButton } from "../../components/GoogleSignInButton";
import { PasswordInput } from "@/app/components/PasswordInput";
import { toast } from "sonner";
import {
  getRememberMePreference,
  getSupabaseBrowserClient,
  setRememberMePreference,
} from "@/lib/api/supabaseClient";
import { isValidEmail } from "@/lib/validators";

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
  const [isLoading, setIsLoading] = useState(false);

  const inFlightRef = useRef(false);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const validateEmail = (value: string) => {
    if (!value.trim()) {
      setEmailError("Email is required");
      return false;
    }
    if (!isValidEmail(value)) {
      setEmailError("Invalid email format");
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
    if (value.length < 8) {
      setPasswordError("Password must be at least 8 characters");
      return false;
    }
    setPasswordError("");
    return true;
  };

  const handleLogin = async () => {
    if (inFlightRef.current) return;

    const isEmailValid = validateEmail(email);
    const isPasswordValid = validatePassword(password);

    if (!isEmailValid || !isPasswordValid) {
      const target = !isEmailValid ? emailInputRef.current : passwordInputRef.current;
      target?.scrollIntoView({ block: "center" });
      target?.focus({ preventScroll: true });
      toast.error("Please fix the errors before continuing");
      return;
    }

    const normalizedEmail = email.trim();
    setSubmitError("");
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
        const message = error.message || "Unable to sign in with those credentials";
        setSubmitError(message);
        toast.error(message);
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
          const message = "Unable to verify your account status. Please try again.";
          setSubmitError(message);
          toast.error(message);
          return;
        }

        if (profile.status === "suspended") {
          await supabase.auth.signOut().catch(() => undefined);
          const message = "Your account is suspended. Contact support.";
          setSubmitError(message);
          toast.error(message);
          return;
        }
      }

      toast.success("Signed in successfully");
      setEmail("");
      setPassword("");
      setSubmitError("");
      onLogin?.();
    } catch (error) {
      console.error("Error signing in:", error);
      const message = "Failed to sign in. Please try again.";
      setSubmitError(message);
      toast.error(message);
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
        className="mt-7 flex flex-col gap-4"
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

        <fieldset disabled={isLoading} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
          <div>
            <Label htmlFor="email" className="text-sm font-medium">
              Email Address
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
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? "login-email-error" : undefined}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (submitError) setSubmitError("");
                  if (emailError) validateEmail(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    passwordInputRef.current?.focus();
                  }
                }}
                onBlur={() => validateEmail(email)}
                className={`h-11 pl-10 ${emailError ? "border-destructive" : ""}`}
              />
            </div>
            {emailError && (
              <p id="login-email-error" role="alert" className="mt-1.5 text-xs text-destructive">
                {emailError}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="password" className="text-sm font-medium">
                Password
              </Label>
              {!hideForgotPassword && (
                <Button
                  type="button"
                  variant="link"
                  className="-my-2.5 -mr-1 inline-flex h-auto min-h-11 items-center px-1 text-xs font-medium [@media(pointer:fine)]:-my-2 [@media(pointer:fine)]:min-h-9"
                  disabled={isLoading}
                  onClick={() => onNavigateToForgotPassword?.()}
                >
                  Forgot password?
                </Button>
              )}
            </div>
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
                aria-invalid={Boolean(passwordError)}
                aria-describedby={passwordError ? "login-password-error" : undefined}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (submitError) setSubmitError("");
                  if (passwordError) validatePassword(e.target.value);
                }}
                onBlur={() => validatePassword(password)}
                className={`h-11 pl-10 ${passwordError ? "border-destructive" : ""}`}
              />
            </div>
            {passwordError && (
              <p id="login-password-error" role="alert" className="mt-1.5 text-xs text-destructive">
                {passwordError}
              </p>
            )}
          </div>

          <div className="flex min-h-11 items-center gap-2.5 py-2">
            <Checkbox
              id="remember"
              aria-labelledby="remember-label"
              checked={rememberMe}
              onCheckedChange={(v) => setRememberMe(v === true)}
            />
            <label
              id="remember-label"
              htmlFor="remember"
              className="cursor-pointer select-none text-sm text-muted-foreground"
            >
              Keep me signed in
            </label>
          </div>

          <Button
            className="group h-11 w-full gap-2 text-sm font-semibold"
            type="submit"
            size="lg"
            loading={isLoading}
          >
            {isLoading ? (
              "Signing in..."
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

        {!hideGoogleSignIn && (
          <GoogleSignInButton label="Continue with Google" disabled={isLoading} />
        )}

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
              className="inline-flex h-auto min-h-11 items-center px-0 text-sm font-semibold [@media(pointer:fine)]:min-h-9"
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
