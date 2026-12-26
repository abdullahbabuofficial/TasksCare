import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Mail, Lock, User, CheckCircle2, Gift, ArrowRight, Info, ChevronDown } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Checkbox } from "../../components/ui/checkbox";
import { AuthLayout } from "../../components/AuthLayout";
import { GoogleSignInButton } from "../../components/GoogleSignInButton";
import { PasswordRequirementsChecklist } from "../../components/PasswordRequirementsChecklist";
import { PasswordInput } from "@/app/components/PasswordInput";
import type { PendingRegistrationDraft } from "@/lib/api/auth";
import { isValidEmail } from "@/lib/validators";
import { normalizeReferralCodeInput } from "@/lib/referralCode";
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

function writeStoredReferralCode(code: string | undefined): void {
  if (typeof window === "undefined") return;
  try {
    if (code) {
      window.localStorage.setItem("pending_referral_code", code);
    } else {
      window.localStorage.removeItem("pending_referral_code");
    }
  } catch {
    // Ignore storage errors in private browsing / restricted contexts.
  }
}

function readQueryReferralCode(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("ref");
}

function hasInvalidReferralFlag(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("invalid_ref") === "1";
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

  /**
   * Invite / referral code (optional).
   * Fix H14: Prioritize fresh URL `?ref=` over any older sessionStorage draft,
   * falling back to draft, then stored `pending_referral_code`.
   */
  const [inviteCode, setInviteCode] = useState(() => {
    const queryRef = normalizeReferralCodeInput(readQueryReferralCode());
    if (queryRef) return queryRef;
    const draft = readRegisterDraft();
    if (draft?.inviteCode?.trim()) return draft.inviteCode.trim();
    return normalizeReferralCodeInput(readStoredReferralCode()) ?? "";
  });

  const [hasPrefilledReferral] = useState(() => {
    const queryRef = normalizeReferralCodeInput(readQueryReferralCode());
    const storedRef = normalizeReferralCodeInput(readStoredReferralCode());
    return Boolean(queryRef || storedRef);
  });

  const [invalidRefNotice] = useState(() => hasInvalidReferralFlag());
  const [showInviteField, setShowInviteField] = useState(() => Boolean(inviteCode));

  const hasSubmittedRef = useRef(false);
  const hasAttemptedSubmitRef = useRef(false);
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
    if (!isValidEmail(value)) return "Please enter a valid email address";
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

  const syncInviteCodeForOAuth = () => {
    const normalized = normalizeReferralCodeInput(inviteCode);
    writeStoredReferralCode(normalized);
  };

  const handleRegister = async () => {
    if (hasSubmittedRef.current) return;
    hasAttemptedSubmitRef.current = true;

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
      return;
    }

    // Controlled `inviteCode` is the sole source of truth on submit; clear storage if emptied.
    const referredBy = normalizeReferralCodeInput(inviteCode);
    writeStoredReferralCode(referredBy);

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
        inviteCode: referredBy ?? "",
        agreeTerms: formData.agreeTerms,
      });
      onRegister?.(registrationDraft);
    } catch (error) {
      hasSubmittedRef.current = false;
      setIsSubmitting(false);
      throw error;
    }
  };

  const normalizedAppliedCode = normalizeReferralCodeInput(inviteCode);
  const showAppliedPill = Boolean(normalizedAppliedCode && hasPrefilledReferral);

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
        className="mt-5 flex flex-col gap-3.5"
      >
        {invalidRefNotice && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              That invite link wasn&apos;t valid — you can still sign up or enter a code below.
            </span>
          </div>
        )}

        {showAppliedPill && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-xl border border-success/25 bg-success/10 px-3 py-2 text-xs text-success-text"
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
              Referral code applied:{" "}
              <strong className="font-mono">{normalizedAppliedCode}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setShowInviteField(true);
                window.requestAnimationFrame(() => inviteCodeInputRef.current?.focus());
              }}
              className="rounded px-1.5 py-0.5 font-semibold underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Edit
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <GoogleSignInButton
            label="Sign up with Google"
            dividerPosition="bottom"
            disabled={isSubmitting}
            onBeforeRedirect={syncInviteCodeForOAuth}
          />
          <p className="-mt-1 text-center text-[11px] leading-relaxed text-muted-foreground">
            By continuing with Google, you agree to our{" "}
            <a
              href={buildFullPath("/terms")}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-foreground underline underline-offset-2 hover:text-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Terms
              <span className="sr-only"> of Service (opens in a new tab)</span>
            </a>{" "}
            and{" "}
            <a
              href={buildFullPath("/privacy")}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-foreground underline underline-offset-2 hover:text-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Privacy Policy
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            .
          </p>
        </div>

        <fieldset disabled={isSubmitting} className="m-0 flex min-w-0 flex-col gap-3.5 border-0 p-0">
          <div>
            <Label htmlFor="name" className="text-sm font-medium">
              Full name
            </Label>
            <div className="relative mt-1.5">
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
                aria-required="true"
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
                onBlur={() => {
                  if (formData.name.trim() || hasAttemptedSubmitRef.current) {
                    setErrors((prev) => ({ ...prev, name: validateName(formData.name) }));
                  }
                }}
                className={`h-11 pl-10 ${errors.name ? "border-destructive" : ""}`}
              />
            </div>
            {errors.name && (
              <p id="register-name-error" role="alert" className="mt-1.5 text-xs text-destructive-text">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="email" className="text-sm font-medium">
              Email address
            </Label>
            <div className="relative mt-1.5">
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
                aria-required="true"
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
                    passwordInputRef.current?.focus();
                  }
                }}
                onBlur={() => {
                  if (formData.email.trim() || hasAttemptedSubmitRef.current) {
                    setErrors((prev) => ({ ...prev, email: validateEmail(formData.email) }));
                  }
                }}
                className={`h-11 pl-10 ${errors.email ? "border-destructive" : ""}`}
              />
            </div>
            {errors.email && (
              <p id="register-email-error" role="alert" className="mt-1.5 text-xs text-destructive-text">
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="password" className="text-sm font-medium">
              Password
            </Label>
            <div className="relative mt-1.5">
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
                aria-required="true"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password
                    ? "register-password-error register-password-requirements"
                    : "register-password-requirements"
                }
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
                onBlur={() => {
                  if (formData.password || hasAttemptedSubmitRef.current) {
                    setErrors((prev) => ({
                      ...prev,
                      password: validatePassword(formData.password),
                    }));
                  }
                }}
                className={`h-11 pl-10 ${errors.password ? "border-destructive" : ""}`}
              />
            </div>
            {errors.password && (
              <p
                id="register-password-error"
                role="alert"
                className="mt-1.5 text-xs text-destructive-text"
              >
                {errors.password}
              </p>
            )}
            <PasswordRequirementsChecklist
              id="register-password-requirements"
              password={formData.password}
              showStrength
            />
          </div>

          <div>
            <Label htmlFor="confirmPassword" className="text-sm font-medium">
              Confirm password
            </Label>
            <div className="relative mt-1.5">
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
                aria-required="true"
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
                onBlur={() => {
                  if (formData.confirmPassword || hasAttemptedSubmitRef.current) {
                    setErrors((prev) => ({
                      ...prev,
                      confirmPassword: validateConfirmPassword(
                        formData.confirmPassword,
                        formData.password,
                      ),
                    }));
                  }
                }}
                className={`h-11 pl-10 ${errors.confirmPassword ? "border-destructive" : ""}`}
              />
            </div>
            {errors.confirmPassword && (
              <p
                id="register-confirm-password-error"
                role="alert"
                className="mt-1.5 text-xs text-destructive-text"
              >
                {errors.confirmPassword}
              </p>
            )}
            {formData.confirmPassword &&
              !errors.confirmPassword &&
              formData.confirmPassword === formData.password && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-success-text">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" /> Passwords match
                </p>
              )}
          </div>

          {/* Optional invite code — collapsed on clean sign-up so mobile form stays compact */}
          <div>
            {!showInviteField ? (
              <button
                type="button"
                aria-expanded={false}
                onClick={() => {
                  setShowInviteField(true);
                  window.requestAnimationFrame(() => inviteCodeInputRef.current?.focus());
                }}
                className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [@media(pointer:fine)]:min-h-9"
              >
                <Gift className="size-3.5 text-primary" aria-hidden="true" />
                <span>Have an invite code?</span>
                <ChevronDown className="size-3.5" aria-hidden="true" />
              </button>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="inviteCode" className="text-sm font-medium">
                    Invite code{" "}
                    <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                  </Label>
                  {inviteCode && (
                    <button
                      type="button"
                      onClick={() => {
                        setInviteCode("");
                        writeStoredReferralCode(undefined);
                      }}
                      className="rounded px-1.5 py-0.5 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="relative mt-1.5">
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
                    onChange={(e) => {
                      const next = e.target.value;
                      setInviteCode(next);
                      if (!next.trim()) {
                        writeStoredReferralCode(undefined);
                      }
                    }}
                    autoComplete="off"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="done"
                    className="h-11 pl-10 font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <div ref={termsContainerRef} className="flex min-h-11 items-start gap-2.5 pt-0.5">
              <Checkbox
                id="terms"
                aria-labelledby="terms-label"
                aria-required="true"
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
              <label
                id="terms-label"
                htmlFor="terms"
                className="cursor-pointer select-none text-sm leading-relaxed text-muted-foreground"
              >
                I agree to the{" "}
                <a
                  href={buildFullPath("/terms")}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="font-medium text-foreground underline underline-offset-4 hover:text-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  Terms of Service
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>{" "}
                and{" "}
                <a
                  href={buildFullPath("/privacy")}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="font-medium text-foreground underline underline-offset-4 hover:text-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  Privacy Policy
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
                .
              </label>
            </div>
            {errors.agreeTerms && (
              <p id="register-terms-error" role="alert" className="mt-1.5 text-xs text-destructive-text">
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
              "Creating account…"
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

        <p className="pt-1 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Button
            type="button"
            variant="link"
            className="inline-flex h-auto min-h-11 items-center px-1.5 text-sm font-semibold [@media(pointer:fine)]:min-h-9"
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
