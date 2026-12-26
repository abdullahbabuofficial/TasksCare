import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  HelpCircle,
  Mail,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Badge } from "../../components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { toast } from "sonner";
import { submitContactMessageRemote } from "@/lib/api/contactApi";
import {
  SUPPORT_EMAIL,
  WHATSAPP_NUMBER,
  WHATSAPP_URL,
  shouldHandleClientNavigation,
} from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";
import { isValidEmail } from "@/lib/validators";
import { cn } from "@/lib/utils";

const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 120;
const MESSAGE_MIN_LENGTH = 10;
const RPC_MESSAGE_MAX_LENGTH = 4000;
const MAX_TOPIC_PREFIX_LENGTH = 40;
const MESSAGE_INPUT_MAX_LENGTH = RPC_MESSAGE_MAX_LENGTH - MAX_TOPIC_PREFIX_LENGTH;
const MESSAGE_WARN_THRESHOLD = MESSAGE_INPUT_MAX_LENGTH - 50;

const FOCUS_LINK_CLASS =
  "rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

type ContactTopicId = "general" | "withdrawal" | "kyc" | "agent";

const CONTACT_TOPICS: {
  id: ContactTopicId;
  optionLabel: string;
  tag: string;
  slaHours: string;
}[] = [
  {
    id: "general",
    optionLabel: "General question (24h target)",
    tag: "General question",
    slaHours: "24",
  },
  {
    id: "withdrawal",
    optionLabel: "Withdrawal issue (12h target)",
    tag: "Withdrawal issue",
    slaHours: "12",
  },
  {
    id: "kyc",
    optionLabel: "KYC re-review (48h target)",
    tag: "KYC re-review",
    slaHours: "48",
  },
  {
    id: "agent",
    optionLabel: "Agent / Campaign inquiry",
    tag: "Agent / Campaign inquiry",
    slaHours: "24",
  },
];

const QUICK_ANSWERS = [
  {
    q: "How long do withdrawals take?",
    a: "Most withdrawals clear within 24–48 hours after admin review.",
  },
  {
    q: "Why was my KYC submission rejected?",
    a: "Check that your NID edges are clearly visible and your selfie matches without glare, then resubmit or contact us for a 48h re-review.",
  },
  {
    q: "Are worker payouts protected?",
    a: "Yes — every live campaign budget is locked in escrow before tasks open.",
  },
];

function formatWhatsappDisplay(digits: string): string {
  if (/^8801\d{9}$/.test(digits)) {
    return `+${digits.slice(0, 3)} ${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  return `+${digits}`;
}

interface PublicContactProps {
  onNavigate?: (path: string) => void;
}

export function PublicContact({ onNavigate }: PublicContactProps) {
  const handleInternalClick = (
    e: MouseEvent<HTMLAnchorElement>,
    path: string,
  ) => {
    if (!onNavigate || !shouldHandleClientNavigation(e)) return;
    e.preventDefault();
    onNavigate(path);
  };

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<ContactTopicId | "">("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<{ name?: string; email?: string; message?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [submittedSlaHours, setSubmittedSlaHours] = useState("24");
  const [copiedEmail, setCopiedEmail] = useState(false);

  const inFlightRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const successPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (submitted) {
      successPanelRef.current?.focus();
    }
  }, [submitted]);

  const validateField = (field: "name" | "email" | "message", rawValue: string): string | undefined => {
    if (field === "name") {
      const trimmed = rawValue.trim();
      if (trimmed.length < NAME_MIN_LENGTH || trimmed.length > NAME_MAX_LENGTH) {
        return "Please enter your full name (2–120 characters).";
      }
      return undefined;
    }
    if (field === "email") {
      if (!isValidEmail(rawValue)) {
        return "Please enter a valid email address.";
      }
      return undefined;
    }
    const trimmed = rawValue.trim();
    if (trimmed.length < MESSAGE_MIN_LENGTH) {
      return "Please add at least 10 characters so we can help.";
    }
    if (trimmed.length > MESSAGE_INPUT_MAX_LENGTH) {
      return `Please keep your message under ${MESSAGE_INPUT_MAX_LENGTH} characters.`;
    }
    return undefined;
  };

  const handleFieldBlur = (field: "name" | "email" | "message", rawValue: string) => {
    if (!hasAttemptedSubmit && rawValue.trim().length === 0) return;
    const fieldError = validateField(field, rawValue);
    setErrors((prev) => ({ ...prev, [field]: fieldError }));
  };

  const focusFirstInvalid = (next: typeof errors) => {
    const target = next.name
      ? nameInputRef.current
      : next.email
        ? emailInputRef.current
        : next.message
          ? messageInputRef.current
          : null;
    if (!target) return;
    target.focus();
    target.scrollIntoView({ block: "center" });
  };

  const validate = (): boolean => {
    const next: typeof errors = {};
    const nameErr = validateField("name", name);
    const emailErr = validateField("email", email);
    const messageErr = validateField("message", message);

    if (nameErr) next.name = nameErr;
    if (emailErr) next.email = emailErr;
    if (messageErr) next.message = messageErr;

    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstInvalid(next);
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (inFlightRef.current) return;
    setHasAttemptedSubmit(true);
    setSubmitError(null);
    if (!validate()) return;

    const selectedTopic = CONTACT_TOPICS.find((t) => t.id === topic);
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();
    const payloadMessage = selectedTopic
      ? `[${selectedTopic.tag}] ${trimmedMessage}`
      : trimmedMessage;

    inFlightRef.current = true;
    setSubmitting(true);
    try {
      await submitContactMessageRemote({
        name: name.trim(),
        email: trimmedEmail,
        message: payloadMessage.slice(0, RPC_MESSAGE_MAX_LENGTH),
      });
      const slaHours = selectedTopic?.slaHours ?? "24";
      setSubmittedEmail(trimmedEmail);
      setSubmittedSlaHours(slaHours);
      setSubmitted(true);
      setName("");
      setEmail("");
      setTopic("");
      setMessage("");
      setErrors({});
      setSubmitError(null);
      setHasAttemptedSubmit(false);
      toast.success(`Message sent — we'll reply within ${slaHours} hours.`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not send your message right now. Please try again shortly.";
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const handleCopyEmail = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopiedEmail(true);
      toast.success("Email copied");
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedEmail(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      toast.error("Could not copy email");
    }
  };

  const isMessageNearLimit = message.length >= MESSAGE_WARN_THRESHOLD;

  return (
    <div>
      {/* Hero */}
      <section className="relative isolate overflow-hidden border-b border-border/60 bg-gradient-to-br from-primary/[0.10] via-card to-secondary/[0.06]">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-48 bg-[radial-gradient(ellipse_60%_60%_at_50%_-20%,color-mix(in_srgb,var(--primary)_15%,transparent),transparent)]" />
        <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
          <div className="max-w-2xl">
            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary"
            >
              Contact
            </Badge>
            <h1 className="mt-3.5 text-3xl font-bold leading-[1.12] tracking-tight sm:mt-4 sm:text-4xl lg:text-5xl">
              Get in touch with the TasksCare team.
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted-foreground sm:mt-5 sm:text-lg">
              Questions about your account, KYC, withdrawals, or running a campaign as an agent?
              Drop us a line — a real person responds within 24 hours.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-10">
          {/* Form */}
          <div className="min-w-0 lg:col-span-7">
            <Card className="gap-0 rounded-none border-0 bg-transparent p-0 shadow-none sm:rounded-2xl sm:border sm:border-border/80 sm:bg-card sm:p-6 sm:shadow-xs">
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                Send us a message
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                We reply within <span className="tabular-nums font-medium text-foreground">24</span>{" "}
                hours for general questions,{" "}
                <span className="tabular-nums font-medium text-foreground">12</span> hours for
                withdrawal issues, and{" "}
                <span className="tabular-nums font-medium text-foreground">48</span> hours for KYC
                re-reviews.
              </p>

              {submitted ? (
                <div
                  ref={successPanelRef}
                  tabIndex={-1}
                  role="status"
                  aria-live="polite"
                  className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-success/30 bg-success/[0.06] p-6 text-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-8"
                >
                  <span className="flex size-12 items-center justify-center rounded-full bg-success/15 text-success">
                    <CheckCircle2 className="size-6" aria-hidden="true" />
                  </span>
                  <p className="text-base font-semibold text-foreground">Thanks — we got it.</p>
                  <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
                    We&apos;ll reply to{" "}
                    <strong className="break-all font-medium text-foreground">
                      {submittedEmail}
                    </strong>{" "}
                    within <span className="tabular-nums">{submittedSlaHours}</span> hours.
                    {WHATSAPP_URL
                      ? " For urgent issues, reach us via the direct contact details on this page."
                      : " You can also find our direct contact details on this page."}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2 min-h-11 px-4"
                    onClick={() => {
                      setSubmitted(false);
                      setSubmitError(null);
                    }}
                  >
                    Send another message
                  </Button>
                </div>
              ) : (
                <form
                  className="mt-6 space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSubmit();
                  }}
                  noValidate
                >
                  <fieldset disabled={submitting} className="min-w-0 space-y-4">
                    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                      <div className="min-w-0">
                        <Label htmlFor="contact-name" className="text-sm font-medium">
                          Full name
                        </Label>
                        <Input
                          ref={nameInputRef}
                          id="contact-name"
                          autoComplete="name"
                          autoCapitalize="words"
                          enterKeyHint="next"
                          maxLength={NAME_MAX_LENGTH}
                          placeholder="Jane Doe"
                          aria-required="true"
                          aria-invalid={Boolean(errors.name)}
                          aria-describedby={errors.name ? "contact-name-error" : undefined}
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                            if (submitError) setSubmitError(null);
                          }}
                          onBlur={(e) => handleFieldBlur("name", e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              emailInputRef.current?.focus();
                            }
                          }}
                          className={cn("mt-2 h-11", errors.name && "border-destructive")}
                        />
                        {errors.name && (
                          <p
                            id="contact-name-error"
                            role="alert"
                            className="mt-1.5 text-xs text-destructive-text"
                          >
                            {errors.name}
                          </p>
                        )}
                      </div>
                      <div className="min-w-0">
                        <Label htmlFor="contact-email" className="text-sm font-medium">
                          Email
                        </Label>
                        <Input
                          ref={emailInputRef}
                          id="contact-email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          enterKeyHint="next"
                          placeholder="you@example.com"
                          aria-required="true"
                          aria-invalid={Boolean(errors.email)}
                          aria-describedby={errors.email ? "contact-email-error" : undefined}
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                            if (submitError) setSubmitError(null);
                          }}
                          onBlur={(e) => handleFieldBlur("email", e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              messageInputRef.current?.focus();
                            }
                          }}
                          className={cn("mt-2 h-11", errors.email && "border-destructive")}
                        />
                        {errors.email && (
                          <p
                            id="contact-email-error"
                            role="alert"
                            className="mt-1.5 text-xs text-destructive-text"
                          >
                            {errors.email}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <Label htmlFor="contact-topic" className="text-sm font-medium">
                        Topic{" "}
                        <span className="font-normal text-muted-foreground">(optional)</span>
                      </Label>
                      <Select
                        value={topic}
                        onValueChange={(value) => {
                          setTopic(value as ContactTopicId);
                          if (submitError) setSubmitError(null);
                        }}
                      >
                        <SelectTrigger id="contact-topic" className="mt-2 h-11 w-full min-w-0">
                          <SelectValue placeholder="Select a topic" />
                        </SelectTrigger>
                        <SelectContent>
                          {CONTACT_TOPICS.map((item) => (
                            <SelectItem key={item.id} value={item.id}>
                              {item.optionLabel}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="min-w-0">
                      <Label htmlFor="contact-message" className="text-sm font-medium">
                        How can we help?
                      </Label>
                      <Textarea
                        ref={messageInputRef}
                        id="contact-message"
                        maxLength={MESSAGE_INPUT_MAX_LENGTH}
                        placeholder="Tell us a bit about what you need…"
                        rows={4}
                        aria-required="true"
                        aria-invalid={Boolean(errors.message)}
                        aria-describedby={
                          errors.message ? "contact-message-error" : "contact-message-hint"
                        }
                        value={message}
                        onChange={(e) => {
                          setMessage(e.target.value);
                          if (errors.message) {
                            setErrors((prev) => ({ ...prev, message: undefined }));
                          }
                          if (submitError) setSubmitError(null);
                        }}
                        onBlur={(e) => handleFieldBlur("message", e.target.value)}
                        className={cn(
                          "mt-2 min-h-28 resize-y sm:min-h-32",
                          errors.message && "border-destructive",
                        )}
                      />
                      <div className="mt-1 flex min-h-4 items-start justify-between gap-3 text-xs">
                        {errors.message ? (
                          <p id="contact-message-error" role="alert" className="text-destructive-text">
                            {errors.message}
                          </p>
                        ) : (
                          <span id="contact-message-hint" className="text-muted-foreground">
                            Minimum <span className="tabular-nums">{MESSAGE_MIN_LENGTH}</span>{" "}
                            characters.
                          </span>
                        )}
                        <span
                          className={cn(
                            "shrink-0 tabular-nums",
                            isMessageNearLimit
                              ? "font-medium text-destructive-text"
                              : "text-muted-foreground",
                          )}
                        >
                          {message.length}/{MESSAGE_INPUT_MAX_LENGTH}
                        </span>
                      </div>
                    </div>

                    {submitError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 rounded-xl border border-destructive/35 bg-destructive/[0.07] px-3.5 py-3 text-sm text-destructive-text"
                      >
                        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        <span>{submitError}</span>
                      </div>
                    )}

                    <Button
                      type="submit"
                      size="lg"
                      loading={submitting}
                      className="h-11 w-full gap-2 font-semibold sm:w-auto"
                    >
                      {!submitting && <Send className="size-4" aria-hidden="true" />}
                      {submitting ? "Sending…" : "Send message"}
                    </Button>
                  </fieldset>

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    By submitting, you agree to our{" "}
                    <a
                      href={buildFullPath("/terms")}
                      onClick={(e) => handleInternalClick(e, "/terms")}
                      className={cn(
                        "inline-flex items-center font-medium text-primary underline underline-offset-2 hover:text-primary/80 [@media(pointer:coarse)]:min-h-11",
                        FOCUS_LINK_CLASS,
                      )}
                    >
                      terms of service
                    </a>{" "}
                    and{" "}
                    <a
                      href={buildFullPath("/privacy")}
                      onClick={(e) => handleInternalClick(e, "/privacy")}
                      className={cn(
                        "inline-flex items-center font-medium text-primary underline underline-offset-2 hover:text-primary/80 [@media(pointer:coarse)]:min-h-11",
                        FOCUS_LINK_CLASS,
                      )}
                    >
                      privacy policy
                    </a>
                    . We never share your message outside the TasksCare team.
                  </p>
                </form>
              )}
            </Card>
          </div>

          {/* Side info */}
          <div className="min-w-0 space-y-4 lg:col-span-5">
            <Card className="gap-0 rounded-2xl border-border/80 p-4 shadow-xs sm:p-6">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                Direct contact
              </h2>
              <ul className="mt-4 space-y-4">
                <li className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Mail className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-muted-foreground">Email</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`mailto:${SUPPORT_EMAIL}`}
                        className={cn(
                          "inline-flex min-h-11 items-center break-all text-sm font-medium hover:text-primary md:min-h-8",
                          FOCUS_LINK_CLASS,
                        )}
                      >
                        {SUPPORT_EMAIL}
                      </a>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => void handleCopyEmail()}
                        aria-label={copiedEmail ? "Support email copied" : "Copy support email"}
                        className="shrink-0 border border-border/70 bg-muted/40 hover:bg-muted"
                      >
                        {copiedEmail ? (
                          <Check className="size-4 text-success" aria-hidden="true" />
                        ) : (
                          <Copy className="size-4" aria-hidden="true" />
                        )}
                      </Button>
                    </div>
                  </div>
                </li>
                {WHATSAPP_URL && (
                  <li className="flex items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
                      <Phone className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-muted-foreground">WhatsApp</p>
                      <a
                        href={WHATSAPP_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          "inline-flex min-h-11 flex-col justify-center text-sm font-medium hover:text-success md:min-h-8",
                          FOCUS_LINK_CLASS,
                        )}
                      >
                        <span>Chat with support</span>
                        {WHATSAPP_NUMBER && (
                          <span className="text-xs font-normal tabular-nums text-muted-foreground">
                            {formatWhatsappDisplay(WHATSAPP_NUMBER)}
                          </span>
                        )}
                      </a>
                    </div>
                  </li>
                )}
                <li className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info">
                    <MapPin className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-muted-foreground">Office</p>
                    <p className="text-sm font-medium">Dhaka, Bangladesh</p>
                  </div>
                </li>
              </ul>
            </Card>

            <Card className="gap-0 rounded-2xl border-border/80 p-4 shadow-xs sm:p-6">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                Response times
              </h2>
              <ul className="mt-4 space-y-3 text-sm">
                <li className="flex items-center gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Clock className="size-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="font-medium">General questions:</span> within{" "}
                    <span className="tabular-nums">24</span> hours
                  </span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning-text">
                    <Clock className="size-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="font-medium">Withdrawal issues:</span> within{" "}
                    <span className="tabular-nums">12</span> hours
                  </span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
                    <ShieldCheck className="size-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="font-medium">KYC re-review:</span> within{" "}
                    <span className="tabular-nums">48</span> hours
                  </span>
                </li>
              </ul>
            </Card>

            <Card className="gap-0 rounded-2xl border-border/80 p-4 shadow-xs sm:p-6">
              <div className="flex items-center gap-2">
                <HelpCircle className="size-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-semibold tracking-tight text-foreground">
                  Quick answers
                </h2>
              </div>
              <dl className="mt-3.5 space-y-3 text-sm">
                {QUICK_ANSWERS.map((item) => (
                  <div key={item.q}>
                    <dt className="font-medium text-foreground">{item.q}</dt>
                    <dd className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {item.a}
                    </dd>
                  </div>
                ))}
              </dl>
              <a
                href={buildFullPath("/#faq")}
                onClick={(e) => handleInternalClick(e, "/#faq")}
                className={cn(
                  "mt-3 inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-primary underline-offset-2 hover:underline [@media(pointer:fine)]:min-h-8",
                  FOCUS_LINK_CLASS,
                )}
              >
                View all FAQs
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </a>
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
