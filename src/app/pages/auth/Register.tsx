import { useState, useEffect } from "react";
import { motion } from "motion/react";
import { Mail, Lock, User, Eye, EyeOff, CheckCircle, Gift, ArrowRight } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Checkbox } from "../../components/ui/checkbox";
import { AuthLayout } from "../../components/AuthLayout";
import { GoogleSignInButton } from "../../components/GoogleSignInButton";
import { toast } from "sonner";
import type { PendingRegistrationDraft } from "@/lib/api/auth";
import { isValidEmail } from "@/lib/validators";
import { mergeReferralSources } from "@/lib/referralCode";

interface RegisterProps {
  onRegister?: (registration: PendingRegistrationDraft) => void;
  onNavigateToLogin?: () => void;
}

export function Register({ onRegister, onNavigateToLogin }: RegisterProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    agreeTerms: false,
  });

  const [errors, setErrors] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  /** Invite / referral code (optional). Prefilled from ?ref= or /ref/:code redirect. */
  const [inviteCode, setInviteCode] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = mergeReferralSources(undefined, localStorage.getItem("pending_referral_code"), params.get("ref"));
    if (fromUrl) setInviteCode(fromUrl);
  }, []);

  const validateName = (value: string) => {
    if (!value.trim()) return "Full name is required";
    if (value.trim().length < 2) return "Name must be at least 2 characters";
    return "";
  };

  const validateEmail = (value: string) => {
    if (!value) return "Email is required";
    if (!isValidEmail(value)) return "Invalid email format";
    return "";
  };

  const validatePassword = (value: string) => {
    if (!value) return "Password is required";
    if (value.length < 8) return "Password must be at least 8 characters";
    if (!/(?=.*[a-z])/.test(value)) return "Password must contain at least one lowercase letter";
    if (!/(?=.*[A-Z])/.test(value)) return "Password must contain at least one uppercase letter";
    if (!/(?=.*\d)/.test(value)) return "Password must contain at least one number";
    return "";
  };

  const validateConfirmPassword = (value: string, password: string) => {
    if (!value) return "Please confirm your password";
    if (value !== password) return "Passwords do not match";
    return "";
  };

  const getPasswordStrength = (password: string) => {
    let strength = 0;
    if (password.length >= 8) strength++;
    if (/(?=.*[a-z])/.test(password)) strength++;
    if (/(?=.*[A-Z])/.test(password)) strength++;
    if (/(?=.*\d)/.test(password)) strength++;
    if (/(?=.*[@$!%*?&])/.test(password)) strength++;
    return strength;
  };

  const handleRegister = async () => {
    const nameError = validateName(formData.name);
    const emailError = validateEmail(formData.email);
    const passwordError = validatePassword(formData.password);
    const confirmPasswordError = validateConfirmPassword(formData.confirmPassword, formData.password);

    setErrors({
      name: nameError,
      email: emailError,
      password: passwordError,
      confirmPassword: confirmPasswordError,
    });

    if (nameError || emailError || passwordError || confirmPasswordError) {
      toast.error("Please fix the errors before continuing");
      return;
    }

    if (!formData.agreeTerms) {
      toast.error("You must agree to the Terms of Service");
      return;
    }

    const referredBy = mergeReferralSources(
      inviteCode,
      localStorage.getItem("pending_referral_code"),
      new URLSearchParams(window.location.search).get("ref"),
    );

    const registrationDraft = {
      fullName: formData.name.trim(),
      email: formData.email.trim(),
      password: formData.password,
      ...(referredBy ? { referredBy } : {}),
    };

    setIsLoading(true);
    toast.success("Details saved. Please verify your email to continue.");
    setFormData({
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      agreeTerms: false,
    });
    setErrors({ name: "", email: "", password: "", confirmPassword: "" });
    onRegister?.(registrationDraft);
    setIsLoading(false);
  };

  const passwordStrength = getPasswordStrength(formData.password);
  const strengthLabel = passwordStrength <= 2 ? "Weak" : passwordStrength <= 3 ? "Medium" : "Strong";
  const strengthColor =
    passwordStrength <= 2 ? "bg-destructive" : passwordStrength <= 3 ? "bg-warning" : "bg-success";

  return (
    <AuthLayout
      eyebrow="Join TasksCare"
      heroTitle="Turn Your Time Into Real Income"
      heroSubtitle="Start earning today by completing tasks, growing your network, and unlocking new opportunities designed for freelancers like you."
    >
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Create your account</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">It takes less than a minute. No credit card needed.</p>
      </motion.div>

      <motion.form
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        onSubmit={(e) => {
          e.preventDefault();
          void handleRegister();
        }}
        noValidate
        className="mt-7 space-y-4"
      >
        <div>
          <Label htmlFor="name" className="text-sm font-medium">Full name</Label>
          <div className="relative mt-2">
            <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="name"
              autoComplete="name"
              placeholder="Jane Doe"
              value={formData.name}
              onChange={(e) => {
                setFormData({ ...formData, name: e.target.value });
                if (errors.name) setErrors({ ...errors, name: validateName(e.target.value) });
              }}
              onBlur={() => setErrors({ ...errors, name: validateName(formData.name) })}
              className={`h-11 pl-10 ${errors.name ? "border-destructive" : ""}`}
            />
          </div>
          {errors.name && <p className="mt-1 text-xs text-destructive">{errors.name}</p>}
        </div>

        <div>
          <Label htmlFor="email" className="text-sm font-medium">Email address</Label>
          <div className="relative mt-2">
            <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={formData.email}
              onChange={(e) => {
                setFormData({ ...formData, email: e.target.value });
                if (errors.email) setErrors({ ...errors, email: validateEmail(e.target.value) });
              }}
              onBlur={() => setErrors({ ...errors, email: validateEmail(formData.email) })}
              className={`h-11 pl-10 ${errors.email ? "border-destructive" : ""}`}
            />
          </div>
          {errors.email && <p className="mt-1 text-xs text-destructive">{errors.email}</p>}
        </div>

        <div>
          <Label htmlFor="inviteCode" className="text-sm font-medium">
            Invite code <span className="text-xs font-normal text-muted-foreground">(optional)</span>
          </Label>
          <div className="relative mt-2">
            <Gift className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="inviteCode"
              placeholder="From a friend's invite link"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="h-11 pl-10 font-mono text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="password" className="text-sm font-medium">Password</Label>
            <div className="relative mt-2">
              <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="••••••••"
                value={formData.password}
                onChange={(e) => {
                  setFormData({ ...formData, password: e.target.value });
                  if (errors.password) setErrors({ ...errors, password: validatePassword(e.target.value) });
                }}
                onBlur={() => setErrors({ ...errors, password: validatePassword(formData.password) })}
                className={`h-11 pl-10 pr-10 ${errors.password ? "border-destructive" : ""}`}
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
            {errors.password && <p className="mt-1 text-xs text-destructive">{errors.password}</p>}
          </div>

          <div>
            <Label htmlFor="confirmPassword" className="text-sm font-medium">Confirm password</Label>
            <div className="relative mt-2">
              <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="••••••••"
                value={formData.confirmPassword}
                onChange={(e) => {
                  setFormData({ ...formData, confirmPassword: e.target.value });
                  if (errors.confirmPassword) {
                    setErrors({ ...errors, confirmPassword: validateConfirmPassword(e.target.value, formData.password) });
                  }
                }}
                onBlur={() => setErrors({ ...errors, confirmPassword: validateConfirmPassword(formData.confirmPassword, formData.password) })}
                className={`h-11 pl-10 pr-10 ${errors.confirmPassword ? "border-destructive" : ""}`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                aria-label={showConfirmPassword ? "Hide password" : "Show password"}
              >
                {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {errors.confirmPassword && <p className="mt-1 text-xs text-destructive">{errors.confirmPassword}</p>}
            {formData.confirmPassword && !errors.confirmPassword && formData.confirmPassword === formData.password && (
              <p className="mt-1 flex items-center gap-1 text-xs text-success">
                <CheckCircle className="size-3" /> Passwords match
              </p>
            )}
          </div>
        </div>

        {formData.password && (
          <div className="rounded-lg border border-border/60 bg-muted/30 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Password strength</span>
              <span
                className={`text-xs font-semibold ${
                  passwordStrength <= 2 ? "text-destructive" : passwordStrength <= 3 ? "text-warning" : "text-success"
                }`}
              >
                {strengthLabel}
              </span>
            </div>
            <div className="mt-2 flex gap-1">
              {[...Array(5)].map((_, i) => (
                <div
                  key={i}
                  className={`h-1 flex-1 rounded-full transition-colors ${i < passwordStrength ? strengthColor : "bg-muted"}`}
                />
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              At least 8 characters with one uppercase, one lowercase, and one number.
            </p>
          </div>
        )}

        <div className="flex items-start gap-2 pt-1">
          <Checkbox
            id="terms"
            checked={formData.agreeTerms}
            onCheckedChange={(checked) => setFormData({ ...formData, agreeTerms: checked as boolean })}
            className="mt-0.5"
          />
          <label htmlFor="terms" className="cursor-pointer text-sm leading-snug text-muted-foreground">
            I agree to the <span className="font-medium text-foreground">Terms of Service</span> and{" "}
            <span className="font-medium text-foreground">Privacy Policy</span>.
          </label>
        </div>

        <Button
          className="group h-11 w-full gap-2 text-sm font-semibold"
          type="submit"
          size="lg"
          disabled={!formData.agreeTerms || isLoading}
        >
          {isLoading ? (
            "Creating account..."
          ) : (
            <>
              Create account
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </Button>

        <GoogleSignInButton label="Sign up with Google" disabled={isLoading} />

        <p className="pt-1 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Button
            type="button"
            variant="link"
            className="h-auto p-0 text-sm font-semibold"
            disabled={isNavigating || isLoading}
            onClick={() => {
              setIsNavigating(true);
              onNavigateToLogin?.();
            }}
          >
            Sign in
          </Button>
        </p>
      </motion.form>
    </AuthLayout>
  );
}
