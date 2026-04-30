import { useState, useEffect } from "react";
import { Mail, Lock, User, Eye, EyeOff, CheckCircle, Gift } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Checkbox } from "../../components/ui/checkbox";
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
    if (!value.trim()) {
      return "Full name is required";
    }
    if (value.trim().length < 2) {
      return "Name must be at least 2 characters";
    }
    return "";
  };

  const validateEmail = (value: string) => {
    if (!value) {
      return "Email is required";
    }
    if (!isValidEmail(value)) {
      return "Invalid email format";
    }
    return "";
  };

  const validatePassword = (value: string) => {
    if (!value) {
      return "Password is required";
    }
    if (value.length < 8) {
      return "Password must be at least 8 characters";
    }
    if (!/(?=.*[a-z])/.test(value)) {
      return "Password must contain at least one lowercase letter";
    }
    if (!/(?=.*[A-Z])/.test(value)) {
      return "Password must contain at least one uppercase letter";
    }
    if (!/(?=.*\d)/.test(value)) {
      return "Password must contain at least one number";
    }
    return "";
  };

  const validateConfirmPassword = (value: string, password: string) => {
    if (!value) {
      return "Please confirm your password";
    }
    if (value !== password) {
      return "Passwords do not match";
    }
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

  return (
    <div className="auth-screen">
      <Card className="w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-dark">
            <svg className="size-8 text-primary-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="text-xl font-semibold">Create Account</h1>
          <p className="mt-1 text-sm text-muted-foreground">Join TasksCare and start earning</p>
        </div>

        <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleRegister();
            }}
            noValidate
            className="space-y-4"
          >
          <div>
            <Label htmlFor="name">Full Name</Label>
            <div className="relative mt-2">
              <User className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="name"
                placeholder="John Doe"
                value={formData.name}
                onChange={(e) => {
                  setFormData({ ...formData, name: e.target.value });
                  if (errors.name) setErrors({ ...errors, name: validateName(e.target.value) });
                }}
                onBlur={() => setErrors({ ...errors, name: validateName(formData.name) })}
                className={`pl-10 ${errors.name ? "border-destructive" : ""}`}
              />
            </div>
            {errors.name && <p className="mt-1 text-xs text-destructive">{errors.name}</p>}
          </div>

          <div>
            <Label htmlFor="email">Email Address</Label>
            <div className="relative mt-2">
              <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={formData.email}
                onChange={(e) => {
                  setFormData({ ...formData, email: e.target.value });
                  if (errors.email) setErrors({ ...errors, email: validateEmail(e.target.value) });
                }}
                onBlur={() => setErrors({ ...errors, email: validateEmail(formData.email) })}
                className={`pl-10 ${errors.email ? "border-destructive" : ""}`}
              />
            </div>
            {errors.email && <p className="mt-1 text-xs text-destructive">{errors.email}</p>}
          </div>

          <div>
            <Label htmlFor="inviteCode">Invite code (optional)</Label>
            <div className="relative mt-2">
              <Gift className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="inviteCode"
                placeholder="Code from invite link (optional)"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                className="pl-10 font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="password">Password</Label>
            <div className="relative mt-2">
              <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={formData.password}
                onChange={(e) => {
                  setFormData({ ...formData, password: e.target.value });
                  if (errors.password) setErrors({ ...errors, password: validatePassword(e.target.value) });
                }}
                onBlur={() => setErrors({ ...errors, password: validatePassword(formData.password) })}
                className={`pl-10 pr-10 ${errors.password ? "border-destructive" : ""}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {formData.password && (
              <div className="mt-2">
                <div className="flex gap-1">
                  {[...Array(5)].map((_, i) => (
                    <div
                      key={i}
                      className={`h-1 flex-1 rounded-full transition-colors ${i < passwordStrength
                          ? passwordStrength <= 2
                            ? "bg-destructive"
                            : passwordStrength <= 3
                              ? "bg-warning"
                              : "bg-success"
                          : "bg-muted"
                        }`}
                    />
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Password strength: {passwordStrength <= 2 ? "Weak" : passwordStrength <= 3 ? "Medium" : "Strong"}
                </p>
              </div>
            )}
            {errors.password && <p className="mt-1 text-xs text-destructive">{errors.password}</p>}
          </div>

          <div>
            <Label htmlFor="confirmPassword">Confirm Password</Label>
            <div className="relative mt-2">
              <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                placeholder="••••••••"
                value={formData.confirmPassword}
                onChange={(e) => {
                  setFormData({ ...formData, confirmPassword: e.target.value });
                  if (errors.confirmPassword) {
                    setErrors({ ...errors, confirmPassword: validateConfirmPassword(e.target.value, formData.password) });
                  }
                }}
                onBlur={() => setErrors({ ...errors, confirmPassword: validateConfirmPassword(formData.confirmPassword, formData.password) })}
                className={`pl-10 pr-10 ${errors.confirmPassword ? "border-destructive" : ""}`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showConfirmPassword ? "Hide password" : "Show password"}
              >
                {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {formData.confirmPassword && !errors.confirmPassword && formData.confirmPassword === formData.password && (
              <p className="mt-1 flex items-center gap-1 text-xs text-success">
                <CheckCircle className="size-3" /> Passwords match
              </p>
            )}
            {errors.confirmPassword && <p className="mt-1 text-xs text-destructive">{errors.confirmPassword}</p>}
          </div>

          <div className="flex items-start space-x-2">
            <Checkbox
              id="terms"
              checked={formData.agreeTerms}
              onCheckedChange={(checked) => setFormData({ ...formData, agreeTerms: checked as boolean })}
            />
            <label htmlFor="terms" className="text-sm text-muted-foreground cursor-pointer leading-none">
              I agree to the Terms of Service and Privacy Policy
            </label>
          </div>

          <Button className="w-full" type="submit" size="lg" disabled={!formData.agreeTerms || isLoading}>
            {isLoading ? "Creating Account..." : "Create Account"}
          </Button>

          <div className="text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              disabled={isNavigating || isLoading}
              onClick={() => {
                setIsNavigating(true);
                onNavigateToLogin?.();
              }}
            >
              Sign In
            </Button>
          </div>
          </form>
      </Card>
    </div>
  );
}
