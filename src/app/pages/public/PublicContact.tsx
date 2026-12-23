import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  Mail,
  MapPin,
  Phone,
  Send,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Check,
  Copy,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Badge } from "../../components/ui/badge";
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
const MESSAGE_MAX_LENGTH = 4000;
const MESSAGE_WARN_THRESHOLD = 3950;

const FOCUS_LINK_CLASS =
  "rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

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
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<{ name?: string; email?: string; message?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const inFlightRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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
    const trimmedName = name.trim();
    const trimmedMessage = message.trim();

    if (trimmedName.length < NAME_MIN_LENGTH || trimmedName.length > NAME_MAX_LENGTH) {
      next.name = "Please enter your full name (2–120 characters).";
    }
    if (!isValidEmail(email)) {
      next.email = "Please enter a valid email address.";
    }
    if (trimmedMessage.length < MESSAGE_MIN_LENGTH) {
      next.message = "Please add at least 10 characters so we can help.";
    } else if (trimmedMessage.length > MESSAGE_MAX_LENGTH) {
      next.message = "Please keep your message under 4000 characters.";
    }

    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstInvalid(next);
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (inFlightRef.current) return;
    if (!validate()) return;
    inFlightRef.current = true;
    setSubmitting(true);
    try {
      await submitContactMessageRemote({
        name: name.trim(),
        email: email.trim(),
        message: message.trim(),
      });
      setSubmitted(true);
      setName("");
      setEmail("");
      setMessage("");
      setErrors({});
      toast.success("Message sent — we'll reply within 24 hours.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send message");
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
        <div className="relative mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-20">
          <Badge
            variant="outline"
            className="border-primary/30 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary"
          >
            Contact
          </Badge>
          <h1 className="mt-4 text-3xl font-bold leading-[1.12] tracking-tight sm:text-4xl lg:text-5xl">
            Get in touch with the TasksCare team.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Questions about your account, KYC, withdrawals, or running a campaign as an agent?
            Drop us a line — a real person responds, usually within a few hours.
          </p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Form */}
          <div className="lg:col-span-7">
            <Card className="gap-0 rounded-2xl border-border/80 p-6 shadow-xs sm:p-7">
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                Send us a message
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                We respond to every message within <span className="tabular-nums">24</span> business
                hours.
              </p>

              {submitted ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-success/30 bg-success/[0.06] p-8 text-center"
                >
                  <span className="flex size-12 items-center justify-center rounded-full bg-success/15 text-success">
                    <CheckCircle2 className="size-6" aria-hidden="true" />
                  </span>
                  <p className="text-base font-semibold">Thanks — we got it.</p>
                  <p className="max-w-sm text-sm text-muted-foreground">
                    We&apos;ll reply to your email within{" "}
                    <span className="tabular-nums">24</span> hours.
                    {WHATSAPP_URL
                      ? " For urgent issues, reach us via the direct contact details on this page."
                      : " You can also find our direct contact details on this page."}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2 min-h-11 px-4"
                    onClick={() => setSubmitted(false)}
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
                  <fieldset disabled={submitting} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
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
                          aria-invalid={Boolean(errors.name)}
                          aria-describedby={errors.name ? "contact-name-error" : undefined}
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                          }}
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
                            className="mt-1.5 text-xs text-destructive"
                          >
                            {errors.name}
                          </p>
                        )}
                      </div>
                      <div>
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
                          aria-invalid={Boolean(errors.email)}
                          aria-describedby={errors.email ? "contact-email-error" : undefined}
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                          }}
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
                            className="mt-1.5 text-xs text-destructive"
                          >
                            {errors.email}
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="contact-message" className="text-sm font-medium">
                        How can we help?
                      </Label>
                      <Textarea
                        ref={messageInputRef}
                        id="contact-message"
                        maxLength={MESSAGE_MAX_LENGTH}
                        placeholder="Tell us a bit about what you need…"
                        rows={4}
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
                        }}
                        className={cn(
                          "mt-2 min-h-24 resize-none sm:min-h-32",
                          errors.message && "border-destructive",
                        )}
                      />
                      <div className="mt-1 flex min-h-4 items-start justify-between gap-3 text-xs">
                        {errors.message ? (
                          <p id="contact-message-error" role="alert" className="text-destructive">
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
                            isMessageNearLimit ? "font-medium text-destructive" : "text-muted-foreground",
                          )}
                        >
                          {message.length}/{MESSAGE_MAX_LENGTH}
                        </span>
                      </div>
                    </div>

                    <Button
                      type="submit"
                      size="lg"
                      loading={submitting}
                      className="h-11 w-full gap-2 sm:w-auto"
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
                        "font-medium text-primary underline underline-offset-2 hover:text-primary/80",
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
                        "font-medium text-primary underline underline-offset-2 hover:text-primary/80",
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
          <div className="space-y-4 lg:col-span-5">
            <Card className="gap-0 rounded-2xl border-border/80 p-6 shadow-xs sm:p-7">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Direct contact
              </h2>
              <ul className="mt-4 space-y-4">
                <li className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Mail className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">Email</p>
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
                      <p className="text-xs uppercase tracking-wider text-muted-foreground">
                        WhatsApp
                      </p>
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
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      Office
                    </p>
                    <p className="text-sm font-medium">Dhaka, Bangladesh</p>
                  </div>
                </li>
              </ul>
            </Card>

            <Card className="gap-0 rounded-2xl border-border/80 p-6 shadow-xs sm:p-7">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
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
          </div>
        </div>
      </section>
    </div>
  );
}
