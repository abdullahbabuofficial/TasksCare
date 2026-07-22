import { useState } from "react";
import { motion } from "motion/react";
import { Mail, Lock, Eye, EyeOff, ArrowRight } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Checkbox } from "../../components/ui/checkbox";
import { AuthLayout } from "../../components/AuthLayout";
import { GoogleSignInButton } from "../../components/GoogleSignInButton";
import { toast } from "sonner";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import { isValidEmail } from "@/lib/validators";

interface LoginProps {
  onLogin?: () => void;
  onNavigateToRegister?: () => void;
  onNavigateToForgotPassword?: () => void;
  hideRegister?: boolean;
  hideForgotPassword?: boolean;
  title?: string;
  subtitle?: string;
}

export function Login({
  onLogin,
  onNavigateToRegister,
  onNavigateToForgotPassword,
  hideRegister = false,
  hideForgotPassword = false,
  title = "Welcome back",
  subtitle = "Sign in to keep earning on TasksCare.",
}: LoginProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);

  const validateEmail = (value: string) => {
    if (!value) {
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
    const isEmailValid = validateEmail(email);
    const isPasswordValid = validatePassword(password);

    if (!isEmailValid || !isPasswordValid) {
      toast.error("Please fix the errors before continuing");
      return;
    }

    const normalizedEmail = email.trim();
    setIsLoading(true);

    try {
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
        const { data: profile } = await supabase
          .from("profiles")
          .select("status")
          .eq("id", userId)
          .single();
        if (profile?.status === "suspended") {
          await supabase.auth.signOut();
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
      setIsLoading(false);
    }
  };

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
        <div>
          <Label htmlFor="email" className="text-sm font-medium">Email Address</Label>
          <div className="relative mt-2">
            <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) validateEmail(e.target.value);
              }}
              onBlur={() => validateEmail(email)}
              className={`h-11 pl-10 ${emailError ? "border-destructive" : ""}`}
            />
          </div>
          {emailError && (
            <p className="mt-1 text-xs text-destructive">{emailError}</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-sm font-medium">Password</Label>
            {!hideForgotPassword && (
              <Button
                type="button"
                variant="link"
                className="h-auto p-0 text-xs font-medium"
                disabled={isNavigating || isLoading}
                onClick={() => {
                  setIsNavigating(true);
                  onNavigateToForgotPassword?.();
                }}
              >
                Forgot password?
              </Button>
            )}
          </div>
          <div className="relative mt-2">
            <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) validatePassword(e.target.value);
              }}
              onBlur={() => validatePassword(password)}
              className={`h-11 pl-10 pr-10 ${passwordError ? "border-destructive" : ""}`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {passwordError && (
            <p className="mt-1 text-xs text-destructive">{passwordError}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Checkbox id="remember" checked={rememberMe} onCheckedChange={(v) => setRememberMe(!!v)} />
          <label htmlFor="remember" className="cursor-pointer text-sm text-muted-foreground">
            Keep me signed in
          </label>
        </div>

        <Button
          className="group h-11 w-full gap-2 text-sm font-semibold"
          type="submit"
          size="lg"
          disabled={isLoading}
        >
          {isLoading ? (
            "Signing in..."
          ) : (
            <>
              Sign in
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </Button>

        <GoogleSignInButton label="Continue with Google" disabled={isLoading} />

        {!hideRegister && (
          <p className="pt-1 text-center text-sm text-muted-foreground">
            New to TasksCare?{" "}
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-sm font-semibold"
              disabled={isNavigating || isLoading}
              onClick={() => {
                setIsNavigating(true);
                onNavigateToRegister?.();
              }}
            >
              Create an account
            </Button>
          </p>
        )}
      </motion.form>
    </AuthLayout>
  );
}
