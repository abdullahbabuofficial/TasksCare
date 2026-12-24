import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Mail, Lock, User, CheckCircle, Gift, ArrowRight } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Checkbox } from "../../components/ui/checkbox";
import { AuthLayout } from "../../components/AuthLayout";
import { GoogleSignInButton } from "../../components/GoogleSignInButton";
import { PasswordInput } from "@/app/components/PasswordInput";
import { toast } from "sonner";
import type { PendingRegistrationDraft } from "@/lib/api/auth";
import { isValidEmail } from "@/lib/validators";
import { mergeReferralSources } from "@/lib/referralCode";
import { buildFullPath } from "@/lib/spaRouteMeta";

const REGISTER_DRAFT_STORAGE_KEY = "tc_register_draft";

interface RegisterFormDraft {
  fullName?: string;
  email?: string;
  inviteCode?: string;
  agreeTerms?: boolean;
}

function readRegisterDraft(): RegisterFormDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(REGISTER_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const candidate = parsed as Record<string, unknown>;
    return {
      fullName: typeof candidate.fullName === "string" ? candidate.fullName : undefined,
      email: typeof candidate.email === "string" ? candidate.email : undefined,
      inviteCode: typeof candidate.inviteCode === "string" ? candidate.inviteCode : undefined,
      agreeTerms: typeof candidate.agreeTerms === "boolean" ? candidate.agreeTerms : undefined,
    };
  } catch {
    return null;
  }
}

function writeRegisterDraft(draft: RegisterFormDraft): void {
  if (typeof window === "undefined") return;
  try {
    // Store only non-sensitive fields — never passwords.
    window.sessionStorage.setItem(
      REGISTER_DRAFT_STORAGE_KEY,
      JSON.stringify({
        fullName: draft.fullName ?? "",
        email: draft.email ?? "",
        inviteCode: draft.inviteCode ?? "",
        agreeTerms: Boolean(draft.agreeTerms),
      }),
    );
  } catch {
    // Ignore storage errors in private browsing / restricted contexts.
  }
}

function clearRegisterDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(REGISTER_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

function readStoredReferralCode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem("pending_referral_code");
  } catch {
    return null;
  }
}

function readQueryReferralCode(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("ref");
}

interface RegisterProps {
  onRegister?: (registration: PendingRegistrationDraft) => void;
  onNavigateToLogin?: () => void;
}

export function Register({ onRegister, onNavigateToLogin }: RegisterProps) {
  const shouldReduceMotion = useReducedMotion();
  const [formData, setFormData] = useState(() => {
    const draft = readRegisterDraft();
    return {
      name: draft?.fullName ?? "",
      email: draft?.email ?? "",
      password: "",
      confirmPassword: "",
      agreeTerms: draft?.agreeTerms ?? false,
    };
  });

  const [errors, setErrors] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    agreeTerms: "",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  /** Invite / referral code (optional). Prefilled from draft, ?ref=, or /ref/:code redirect. */
  const [inviteCode, setInviteCode] = useState(() => {
    const draft = readRegisterDraft();
    const merged = mergeReferralSources(
      draft?.inviteCode,
      readStoredReferralCode(),
      readQueryReferralCode(),
    );
    return merged ?? draft?.inviteCode ?? "";
  });

  const hasSubmittedRef = useRef(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const inviteCodeInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement>(null);
  const termsContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!formData.name && !formData.email && !inviteCode && !formData.agreeTerms) {
      clearRegisterDraft();
      return;
    }
    writeRegisterDraft({
      fullName: formData.name,
      email: formData.email,
      inviteCode,
      agreeTerms: formData.agreeTerms,
    });
  }, [formData.name, formData.email, inviteCode, formData.agreeTerms]);

  const validateName = (value: string) => {
    if (!value.trim()) return "Full name is required";
    if (value.trim().length < 2) return "Name must be at least 2 characters";
    return "";
  };

  const validateEmail = (value: string) => {
    if (!value.trim()) return "Email is required";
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
    if (hasSubmittedRef.current) return;

    const nameError = validateName(formData.name);
    const emailError = validateEmail(formData.email);
    const passwordError = validatePassword(formData.password);
    const confirmPasswordError = validateConfirmPassword(
      formData.confirmPassword,
      formData.password,
    );
    const agreeTermsError = formData.agreeTerms
      ? ""
      : "You must agree to the Terms of Service and Privacy Policy";

    setErrors({
      name: nameError,
      email: emailError,
      password: passwordError,
      confirmPassword: confirmPasswordError,
      agreeTerms: agreeTermsError,
    });

    if (nameError || emailError || passwordError || confirmPasswordError || agreeTermsError) {
      const target: HTMLElement | null = nameError
        ? nameInputRef.current
        : emailError
          ? emailInputRef.current
          : passwordError
            ? passwordInputRef.current
            : confirmPasswordError
              ? confirmPasswordInputRef.current
              : (termsContainerRef.current?.querySelector<HTMLButtonElement>('[role="checkbox"]') ??
                null);
      target?.scrollIntoView({ block: "center" });
      target?.focus({ preventScroll: true });
      toast.error(
        nameError || emailError || passwordError || confirmPasswordError
          ? "Please fix the errors before continuing"
          : "You must agree to the Terms of Service and Privacy Policy",
      );
      return;
    }

    const referredBy = mergeReferralSources(
      inviteCode,
      readStoredReferralCode(),
      readQueryReferralCode(),
    );

    const trimmedName = formData.name.trim();
    const trimmedEmail = formData.email.trim();
    const registrationDraft: PendingRegistrationDraft = {
      fullName: trimmedName,
      email: trimmedEmail,
      password: formData.password,
      ...(referredBy ? { referredBy } : {}),
    };

    hasSubmittedRef.current = true;
    setIsSubmitting(true);

    try {
      // Persist non-sensitive draft so clicking Back from /verify restores inputs.
      writeRegisterDraft({
        fullName: trimmedName,
        email: trimmedEmail,
        inviteCode,
        agreeTerms: formData.agreeTerms,
      });
      toast.success("Next, verify your email to finish creating your account.");
      onRegister?.(registrationDraft);
    } catch (error) {
      hasSubmittedRef.current = false;
      setIsSubmitting(false);
      throw error;
    }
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
        initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Create your account</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          It takes less than a minute. No credit card needed.
        </p>
      </motion.div>

      <motion.form
        initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        onSubmit={(e) => {
          e.preventDefault();
          void handleRegister();
        }}
        noValidate
        className="mt-7 flex flex-col gap-4"
      >
        <fieldset disabled={isSubmitting} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
          <div>
            <Label htmlFor="name" className="text-sm font-medium">
              Full name
            </Label>
            <div className="relative mt-2">
              <User
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                ref={nameInputRef}
                id="name"
                name="name"
                autoComplete="name"
                autoCapitalize="words"
                enterKeyHint="next"
                placeholder="Jane Doe"
                value={formData.name}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "register-name-error" : undefined}
                onChange={(e) => {
                  const value = e.target.value;
                  setFormData((prev) => ({ ...prev, name: value }));
                  if (errors.name) setErrors((prev) => ({ ...prev, name: validateName(value) }));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    emailInputRef.current?.focus();
                  }
                }}
                onBlur={() => setErrors((prev) => ({ ...prev, name: validateName(formData.name) }))}
                className={`h-11 pl-10 ${errors.name ? "border-destructive" : ""}`}
              />
            </div>
            {errors.name && (
              <p id="register-name-error" role="alert" className="mt-1.5 text-xs text-destructive">
                {errors.name}
              </p>
            )}
          </div>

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
                value={formData.email}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "register-email-error" : undefined}
                onChange={(e) => {
                  const value = e.target.value;
                  setFormData((prev) => ({ ...prev, email: value }));
                  if (errors.email) setErrors((prev) => ({ ...prev, email: validateEmail(value) }));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    inviteCodeInputRef.current?.focus();
                  }
                }}
                onBlur={() =>
                  setErrors((prev) => ({ ...prev, email: validateEmail(formData.email) }))
                }
                className={`h-11 pl-10 ${errors.email ? "border-destructive" : ""}`}
              />
            </div>
            {errors.email && (
              <p id="register-email-error" role="alert" className="mt-1.5 text-xs text-destructive">
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="inviteCode" className="text-sm font-medium">
              Invite code{" "}
              <span className="text-xs font-normal text-muted-foreground">(optional)</span>
            </Label>
            <div className="relative mt-2">
              <Gift
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                ref={inviteCodeInputRef}
                id="inviteCode"
                name="inviteCode"
                placeholder="From a friend's invite link"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    passwordInputRef.current?.focus();
                  }
                }}
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                className="h-11 pl-10 font-mono text-base lg:text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col gap-4">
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
                  autoComplete="new-password"
                  enterKeyHint="next"
                  placeholder="••••••••"
                  value={formData.password}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "register-password-error" : undefined}
                  onChange={(e) => {
                    const value = e.target.value;
                    setFormData((prev) => ({ ...prev, password: value }));
                    setErrors((prev) => ({
                      ...prev,
                      ...(prev.password ? { password: validatePassword(value) } : {}),
                      ...(prev.confirmPassword
                        ? { confirmPassword: validateConfirmPassword(formData.confirmPassword, value) }
                        : {}),
                    }));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      confirmPasswordInputRef.current?.focus();
                    }
                  }}
                  onBlur={() =>
                    setErrors((prev) => ({
                      ...prev,
                      password: validatePassword(formData.password),
                    }))
                  }
                  className={`h-11 pl-10 ${errors.password ? "border-destructive" : ""}`}
                />
              </div>
              {errors.password && (
                <p
                  id="register-password-error"
                  role="alert"
                  className="mt-1.5 text-xs text-destructive"
                >
                  {errors.password}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="confirmPassword" className="text-sm font-medium">
                Confirm password
              </Label>
              <div className="relative mt-2">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <PasswordInput
                  ref={confirmPasswordInputRef}
                  id="confirmPassword"
                  name="confirmPassword"
                  autoComplete="new-password"
                  enterKeyHint={formData.agreeTerms ? "go" : "done"}
                  placeholder="••••••••"
                  value={formData.confirmPassword}
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={
                    errors.confirmPassword ? "register-confirm-password-error" : undefined
                  }
                  onChange={(e) => {
                    const value = e.target.value;
                    setFormData((prev) => ({ ...prev, confirmPassword: value }));
                    if (errors.confirmPassword) {
                      setErrors((prev) => ({
                        ...prev,
                        confirmPassword: validateConfirmPassword(value, formData.password),
                      }));
                    }
                  }}
                  onBlur={() =>
                    setErrors((prev) => ({
                      ...prev,
                      confirmPassword: validateConfirmPassword(
                        formData.confirmPassword,
                        formData.password,
                      ),
                    }))
                  }
                  className={`h-11 pl-10 ${errors.confirmPassword ? "border-destructive" : ""}`}
                />
              </div>
              {errors.confirmPassword && (
                <p
                  id="register-confirm-password-error"
                  role="alert"
                  className="mt-1.5 text-xs text-destructive"
                >
                  {errors.confirmPassword}
                </p>
              )}
              {formData.confirmPassword &&
                !errors.confirmPassword &&
                formData.confirmPassword === formData.password && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs text-success">
                    <CheckCircle className="size-3" aria-hidden="true" /> Passwords match
                  </p>
                )}
            </div>
          </div>

          {formData.password && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-border/60 bg-muted/30 p-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Password strength</span>
                <span
                  className={`text-xs font-semibold ${
                    passwordStrength <= 2
                      ? "text-destructive-text"
                      : passwordStrength <= 3
                        ? "text-warning-text"
                        : "text-success"
                  }`}
                >
                  {strengthLabel}
                </span>
              </div>
              <div className="mt-2 flex gap-1" aria-hidden="true">
                {[...Array(5)].map((_, i) => (
                  <div
                    key={i}
                    className={`h-1 flex-1 rounded-full transition-colors ${i < passwordStrength ? strengthColor : "bg-muted"}`}
                  />
                ))}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                At least 8 characters with one uppercase, one lowercase, and one number.
              </p>
            </div>
          )}

          <div>
            <div ref={termsContainerRef} className="flex min-h-11 items-start gap-2.5 pt-1">
              <Checkbox
                id="terms"
                aria-labelledby="terms-label"
                checked={formData.agreeTerms}
                aria-invalid={Boolean(errors.agreeTerms)}
                aria-describedby={errors.agreeTerms ? "register-terms-error" : undefined}
                onCheckedChange={(checked) => {
                  const next = checked === true;
                  setFormData((prev) => ({ ...prev, agreeTerms: next }));
                  if (errors.agreeTerms && next) {
                    setErrors((prev) => ({ ...prev, agreeTerms: "" }));
                  }
                }}
                className="mt-1"
              />
              <div className="text-sm leading-relaxed text-muted-foreground">
                <label id="terms-label" htmlFor="terms" className="cursor-pointer select-none">
                  I agree to the Terms of Service and Privacy Policy.
                </label>
                <div className="relative z-10 mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <a
                    href={buildFullPath("/terms")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 hover:text-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [@media(pointer:fine)]:min-h-9"
                  >
                    Read Terms of Service
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  <a
                    href={buildFullPath("/privacy")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 hover:text-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [@media(pointer:fine)]:min-h-9"
                  >
                    Read Privacy Policy
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </div>
              </div>
            </div>
            {errors.agreeTerms && (
              <p id="register-terms-error" role="alert" className="mt-1.5 text-xs text-destructive">
                {errors.agreeTerms}
              </p>
            )}
          </div>

          <Button
            className="group h-11 w-full gap-2 text-sm font-semibold"
            type="submit"
            size="lg"
            loading={isSubmitting}
          >
            {isSubmitting ? (
              "Creating account..."
            ) : (
              <>
                Create account
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </>
            )}
          </Button>
        </fieldset>

        <GoogleSignInButton label="Sign up with Google" disabled={isSubmitting} />

        <p className="pt-1 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Button
            type="button"
            variant="link"
            className="inline-flex h-auto min-h-11 items-center px-0 text-sm font-semibold [@media(pointer:fine)]:min-h-9"
            disabled={isSubmitting}
            onClick={() => onNavigateToLogin?.()}
          >
            Sign in
          </Button>
        </p>
      </motion.form>
    </AuthLayout>
  );
}
