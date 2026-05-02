import { useState } from "react";
import {
  Mail,
  MapPin,
  Phone,
  Send,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Badge } from "../../components/ui/badge";
import { toast } from "sonner";
import { submitContactMessageRemote } from "@/lib/api/contactApi";
import { isValidEmail } from "@/lib/validators";
import { cn } from "@/lib/utils";

export function PublicContact() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<{ name?: string; email?: string; message?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const validate = (): boolean => {
    const next: typeof errors = {};
    if (name.trim().length < 2) next.name = "Please enter your full name";
    if (!isValidEmail(email)) next.email = "Please enter a valid email";
    if (message.trim().length < 10) next.message = "Please add at least a few sentences";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSubmitting(true);
    try {
      await submitContactMessageRemote({ name: name.trim(), email: email.trim(), message: message.trim() });
      setSubmitted(true);
      setName("");
      setEmail("");
      setMessage("");
      setErrors({});
      toast.success("Message sent — we'll reply within 24 hours.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-primary/[0.10] via-card to-secondary/[0.06]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_60%_60%_at_50%_-20%,hsl(var(--primary)/0.15),transparent)]" />
        <div className="relative mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-20">
          <Badge
            variant="outline"
            className="border-primary/30 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary"
          >
            Contact
          </Badge>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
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
            <Card className="rounded-2xl border-border/60 p-6 sm:p-8">
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                Send us a message
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                We respond to every message within 24 business hours.
              </p>

              {submitted ? (
                <div className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-success/30 bg-success/[0.06] p-8 text-center">
                  <span className="flex size-12 items-center justify-center rounded-full bg-success/15 text-success">
                    <CheckCircle2 className="size-6" />
                  </span>
                  <p className="text-base font-semibold">Thanks — we got it.</p>
                  <p className="max-w-sm text-sm text-muted-foreground">
                    We&apos;ll reply to your email within 24 hours. For urgent issues, message us
                    on WhatsApp at the number on the right.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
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
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="contact-name" className="text-sm font-medium">
                        Full name
                      </Label>
                      <Input
                        id="contact-name"
                        autoComplete="name"
                        placeholder="Jane Doe"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (errors.name) setErrors({ ...errors, name: undefined });
                        }}
                        className={cn("mt-2 h-11", errors.name && "border-destructive")}
                      />
                      {errors.name && (
                        <p className="mt-1 text-xs text-destructive">{errors.name}</p>
                      )}
                    </div>
                    <div>
                      <Label htmlFor="contact-email" className="text-sm font-medium">
                        Email
                      </Label>
                      <Input
                        id="contact-email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (errors.email) setErrors({ ...errors, email: undefined });
                        }}
                        className={cn("mt-2 h-11", errors.email && "border-destructive")}
                      />
                      {errors.email && (
                        <p className="mt-1 text-xs text-destructive">{errors.email}</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="contact-message" className="text-sm font-medium">
                      How can we help?
                    </Label>
                    <Textarea
                      id="contact-message"
                      placeholder="Tell us a bit about what you need…"
                      rows={6}
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        if (errors.message) setErrors({ ...errors, message: undefined });
                      }}
                      className={cn("mt-2 resize-none", errors.message && "border-destructive")}
                    />
                    <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                      <span>{errors.message ?? "Minimum 10 characters."}</span>
                      <span className="tabular-nums">{message.length}/4000</span>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    size="lg"
                    className="h-11 w-full gap-2 sm:w-auto"
                    disabled={submitting}
                  >
                    {submitting ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                    {submitting ? "Sending…" : "Send message"}
                  </Button>

                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    By submitting, you agree to our terms of service and privacy policy. We never
                    share your message outside the TasksCare team.
                  </p>
                </form>
              )}
            </Card>
          </div>

          {/* Side info */}
          <div className="space-y-4 lg:col-span-5">
            <Card className="rounded-2xl border-border/60 p-6">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Direct contact
              </p>
              <ul className="mt-4 space-y-4">
                <li className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Mail className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">Email</p>
                    <a
                      href="mailto:hello@taskscare.app"
                      className="text-sm font-medium hover:text-primary"
                    >
                      hello@taskscare.app
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
                    <Phone className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      WhatsApp
                    </p>
                    <a
                      href="https://wa.me/8801XXXXXXXXX"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-medium hover:text-success"
                    >
                      Chat with support
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info">
                    <MapPin className="size-4" />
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

            <Card className="rounded-2xl border-border/60 p-6">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Response times
              </p>
              <ul className="mt-4 space-y-3 text-sm">
                <li className="flex items-start gap-3">
                  <Clock className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>
                    <span className="font-medium">General questions:</span> within 24 hours
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Clock className="mt-0.5 size-4 shrink-0 text-warning" />
                  <span>
                    <span className="font-medium">Withdrawal issues:</span> within 12 hours
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
                  <span>
                    <span className="font-medium">KYC re-review:</span> within 48 hours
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
