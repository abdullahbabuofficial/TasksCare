import { useRef, useState } from "react";
import { motion } from "motion/react";
import { Mail, Lock, ArrowRight } from "lucide-react";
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
  registrationEnabled?: boolean;
  title?: string;
  subtitle?: string;
}

export function Login({
  onLogin,
  onNavigateToRegister,
  onNavigateToForgotPassword,
  hideRegister = false,
  hideForgotPassword = false,
  registrationEnabled,
  title = "Welcome back",
  subtitle = "Sign in to keep earning on TasksCare.",
}: LoginProps) {
  const [rememberMe, setRememberMe] = useState<boolean>(() => getRememberMePreference());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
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
        toast.error(error.message || "Unable to sign in with those credentials");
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
          toast.error("Unable to verify your account status. Please try again.");
          return;
        }

        if (profile.status === "suspended") {
          await supabase.auth.signOut().catch(() => undefined);
          toast.error("Your account is suspended. Contact support.");
          return;
        }
      }

      toast.success("Signed in successfully");
      setEmail("");
      setPassword("");
      onLogin?.();
    } catch (error) {
      console.error("Error signing in:", error);
      toast.error("Failed to sign in. Please try again.");
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
    }
  };

  const showSignUpsPausedNote =
    registrationEnabled === false || (hideRegister && !hideForgotPassword);

  return (
    <AuthLayout
      eyebrow="Welcome"
      heroTitle="Work Smart. Earn More. Grow Without Limits."
      heroSubtitle="Join a trusted platform where freelancers complete simple tasks, earn real rewards, and build a steady income stream — all in one place."
    >
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
      </motion.div>

      <motion.form
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        onSubmit={(e) => {
          e.preventDefault();
          void handleLogin();
        }}
        noValidate
        className="mt-7 space-y-4"
      >
        <fieldset disabled={isLoading} className="m-0 min-w-0 space-y-4 border-0 p-0">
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
                  className="inline-flex h-auto min-h-11 items-center px-1 text-xs font-medium [@media(pointer:fine)]:min-h-9"
                  disabled={isLoading}
                  onClick={() => onNavigateToForgotPassword?.()}
                >
                  Forgot password?
                </Button>
              )}
            </div>
            <div className="relative mt-1">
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
              checked={rememberMe}
              onCheckedChange={(v) => setRememberMe(v === true)}
            />
            <label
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

        <GoogleSignInButton label="Continue with Google" disabled={isLoading} />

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
              className="inline-flex h-auto min-h-11 items-center px-1 text-sm font-semibold [@media(pointer:fine)]:min-h-9"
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
