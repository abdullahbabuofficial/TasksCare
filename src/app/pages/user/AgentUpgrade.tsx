import { useRef, useState } from "react";
import {
  Shield,
  Building,
  Phone,
  Mail,
  MapPin,
  FileText,
  CheckCircle2,
  Check,
  Sparkles,
  BarChart3,
  Headset,
  Wallet,
  Users,
  ArrowRight,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { UploadProof } from "../../components/UploadProof";
import { PageContainer } from "../../components/ui/page-container";
import { Icon3D, type Icon3DVariant } from "../../components/ui/icon-3d";
import { toast } from "sonner";
import { submitAgentUpgradeRemote, uploadImageToStorage } from "@/lib/api/mutationApi";
import { useApp } from "../../contexts/AppContext";
import { cn } from "@/lib/utils";

interface BenefitItem {
  icon: LucideIcon;
  title: string;
  desc: string;
  variant: Icon3DVariant;
  cardClass: string;
  featured?: boolean;
}

const BENEFITS: BenefitItem[] = [
  {
    icon: Sparkles,
    title: "Unlimited tasks",
    desc: "Launch as many campaigns as you need",
    variant: "primary",
    cardClass:
      "border-primary/20 bg-gradient-to-br from-primary/[0.06] via-card to-card dark:border-primary/25 dark:from-primary/[0.12]",
  },
  {
    icon: BarChart3,
    title: "Analytics & reports",
    desc: "Track approvals, ROI, and spend live",
    variant: "success",
    cardClass:
      "border-success/20 bg-gradient-to-br from-success/[0.06] via-card to-card dark:border-emerald-400/25 dark:from-emerald-500/[0.12]",
  },
  {
    icon: Users,
    title: "Worker communication",
    desc: "Message task workers directly",
    variant: "violet",
    cardClass:
      "border-violet-500/20 bg-gradient-to-br from-violet-500/[0.06] via-card to-card dark:border-violet-400/25 dark:from-violet-500/[0.12]",
  },
  {
    icon: Headset,
    title: "Priority support",
    desc: "Dedicated faster team responses",
    variant: "warning",
    cardClass:
      "border-orange-500/20 bg-gradient-to-br from-orange-500/[0.06] via-card to-card dark:border-orange-400/25 dark:from-orange-500/[0.12]",
  },
  {
    icon: Wallet,
    title: "Withdraw ROI",
    desc: "Move campaign profits straight to your wallet across 7 payout methods",
    variant: "accent",
    cardClass:
      "border-amber-500/25 bg-gradient-to-br from-amber-400/[0.1] via-card to-card sm:col-span-2 dark:border-amber-400/25 dark:from-amber-400/[0.12]",
    featured: true,
  },
];

type UpgradeFieldErrorKey = "businessName" | "contactNumber" | "kycDocument";

export function AgentUpgrade() {
  const { user, setActiveTab, refreshData } = useApp();
  const [formData, setFormData] = useState({
    businessName: "",
    contactNumber: user.phone ?? "",
    email: user.email,
    address: user.address ?? "",
    description: "",
  });
  const [kycDocument, setKycDocument] = useState<string | undefined>();
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<UpgradeFieldErrorKey, string>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const businessRef = useRef<HTMLInputElement>(null);
  const contactRef = useRef<HTMLInputElement>(null);
  const kycContainerRef = useRef<HTMLDivElement>(null);

  const handleSubmit = async () => {
    const errors: Partial<Record<UpgradeFieldErrorKey, string>> = {};
    if (!formData.businessName.trim()) errors.businessName = "Business name is required.";
    if (!formData.contactNumber.trim()) errors.contactNumber = "Contact number is required.";
    if (!kycDocument) errors.kycDocument = "Please upload a valid KYC document.";

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (errors.businessName) businessRef.current?.focus();
      else if (errors.contactNumber) contactRef.current?.focus();
      else if (errors.kycDocument) {
        kycContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      toast.error("Please fill all required fields and upload your KYC document");
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      let kycUrl = kycDocument!;
      if (kycUrl.startsWith("data:")) {
        kycUrl = await uploadImageToStorage(
          "kyc-documents",
          `${user.id}/upgrade-${Date.now()}.jpg`,
          kycUrl,
        );
      }
      await submitAgentUpgradeRemote({
        business_name: formData.businessName.trim(),
        contact_number: formData.contactNumber.trim(),
        email: formData.email.trim(),
        address: formData.address.trim() || undefined,
        description: formData.description.trim() || undefined,
        kyc_document_url: kycUrl,
      });
      toast.success("Agent upgrade request submitted! Awaiting admin approval.");
      setSubmitted(true);
      refreshData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit request");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <PageContainer variant="form">
        <Card className="gap-0 rounded-2xl border-success/30 bg-gradient-to-b from-success/[0.08] via-card to-card p-6 text-center shadow-sm sm:p-10">
          <div className="mx-auto mb-5 flex justify-center">
            <Icon3D icon={CheckCircle2} variant="success" size="xl" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Application submitted</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Our admin team will review your business details and KYC document within 2–3 business days.
          </p>
          <Button className="mt-6 gap-2" onClick={() => setActiveTab("home")}>
            Back to home
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="form">
      {/* Executive Agent Toolkit Hero + 3D Benefit Grid */}
      <Card className="gap-0 overflow-hidden rounded-2xl border border-border/70 p-0 shadow-[0_14px_40px_-20px_rgba(10,22,40,0.35)] dark:border-white/[0.09]">
        <div className="relative overflow-hidden bg-gradient-to-br from-[#081224] via-[#0e2246] to-[#113163] p-5 text-white sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-14 size-60 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.2)_0%,rgba(251,191,36,0)_70%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-200/35 to-transparent"
          />
          <div className="relative flex items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/25 bg-amber-300/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-200">
                <Shield className="size-3" aria-hidden="true" />
                Agent Program
              </span>
              <h1 className="mt-2.5 text-xl font-bold leading-tight tracking-tight text-white sm:text-2xl">
                Agent toolkit
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-300 sm:text-sm">
                Publish verified campaigns, manage workers, and scale your payouts.
              </p>
            </div>
            <Icon3D
              icon={Shield}
              variant="accent"
              size="lg"
              className="size-12 rounded-2xl sm:size-14"
              iconClassName="size-6 sm:size-7"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 bg-muted/20 p-4 sm:grid-cols-2 sm:gap-3 sm:p-5 dark:bg-white/[0.015]">
          {BENEFITS.map((b) => (
            <div
              key={b.title}
              className={cn(
                "group flex items-center gap-3.5 rounded-xl border p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-px hover:shadow-sm",
                b.cardClass,
              )}
            >
              <Icon3D
                icon={b.icon}
                variant={b.variant}
                size="md"
                interactive
                className="size-10 rounded-xl"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold leading-tight text-foreground">{b.title}</p>
                  {b.featured && (
                    <Badge
                      variant="outline"
                      className="rounded-full border-amber-500/30 bg-amber-400/18 px-2 py-0 text-[11px] font-semibold text-amber-800 dark:border-amber-300/30 dark:bg-amber-300/18 dark:text-amber-200"
                    >
                      Direct payout
                    </Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{b.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Application Form */}
      <Card className="gap-0 rounded-2xl border-border/70 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 dark:border-white/[0.08]">
        <form
          noValidate
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit();
          }}
        >
          <fieldset className="min-w-0 space-y-4">
            <legend className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Business details
            </legend>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="businessName" className="text-xs font-medium text-foreground/90">
                  Business name <span className="text-destructive-text" aria-hidden="true">*</span>
                </Label>
                <div className="relative">
                  <Building
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70"
                    aria-hidden="true"
                  />
                  <Input
                    ref={businessRef}
                    id="businessName"
                    name="businessName"
                    placeholder="Acme Digital Ltd."
                    value={formData.businessName}
                    onChange={(e) => {
                      setFormData({ ...formData, businessName: e.target.value });
                      if (fieldErrors.businessName) {
                        setFieldErrors((p) => ({ ...p, businessName: undefined }));
                      }
                    }}
                    className="h-11 rounded-xl pl-9 sm:h-10"
                    autoComplete="organization"
                    enterKeyHint="next"
                    required
                    aria-invalid={Boolean(fieldErrors.businessName)}
                    aria-describedby={fieldErrors.businessName ? "businessName-error" : undefined}
                  />
                </div>
                {fieldErrors.businessName && (
                  <p id="businessName-error" role="alert" className="text-xs font-medium text-destructive-text">
                    {fieldErrors.businessName}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="contactNumber" className="text-xs font-medium text-foreground/90">
                  Contact number <span className="text-destructive-text" aria-hidden="true">*</span>
                </Label>
                <div className="relative">
                  <Phone
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70"
                    aria-hidden="true"
                  />
                  <Input
                    ref={contactRef}
                    id="contactNumber"
                    name="contactNumber"
                    type="tel"
                    inputMode="tel"
                    placeholder="01XXXXXXXXX"
                    value={formData.contactNumber}
                    onChange={(e) => {
                      setFormData({ ...formData, contactNumber: e.target.value });
                      if (fieldErrors.contactNumber) {
                        setFieldErrors((p) => ({ ...p, contactNumber: undefined }));
                      }
                    }}
                    className="h-11 rounded-xl pl-9 tabular-nums sm:h-10"
                    autoComplete="tel"
                    enterKeyHint="next"
                    required
                    aria-invalid={Boolean(fieldErrors.contactNumber)}
                    aria-describedby={fieldErrors.contactNumber ? "contactNumber-error" : undefined}
                  />
                </div>
                {fieldErrors.contactNumber && (
                  <p id="contactNumber-error" role="alert" className="text-xs font-medium text-destructive-text">
                    {fieldErrors.contactNumber}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-medium text-foreground/90">
                Email address
              </Label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70"
                  aria-hidden="true"
                />
                <Input
                  id="email"
                  name="email"
                  type="email"
                  inputMode="email"
                  placeholder="business@example.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="h-11 rounded-xl pl-9 sm:h-10"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="address" className="text-xs font-medium text-foreground/90">
                  Address
                </Label>
                <span className="text-[11px] text-muted-foreground">Optional</span>
              </div>
              <div className="relative">
                <MapPin
                  className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground/70"
                  aria-hidden="true"
                />
                <Textarea
                  id="address"
                  name="address"
                  rows={2}
                  placeholder="Street, city, country"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="min-h-[68px] rounded-xl pl-9"
                  autoComplete="street-address"
                />
              </div>
            </div>
          </fieldset>

          <div className="border-t border-border/60 pt-5">
            <fieldset className="min-w-0 space-y-4">
              <legend className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Application &amp; verification
              </legend>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="description" className="text-xs font-medium text-foreground/90">
                    Why upgrade?
                  </Label>
                  <span className="text-[11px] text-muted-foreground">Optional</span>
                </div>
                <Textarea
                  id="description"
                  name="description"
                  placeholder="Tell us about your goals, expected volume, or use case…"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="min-h-[84px] rounded-xl"
                  rows={3}
                />
              </div>

              <div ref={kycContainerRef} className="space-y-1.5">
                <Label className="text-xs font-medium text-foreground/90">
                  KYC document <span className="text-destructive-text" aria-hidden="true">*</span>
                </Label>
                <UploadProof
                  preview={kycDocument}
                  title="Upload KYC document"
                  dropLabel="Drag & drop or click to browse"
                  description="NID, passport, or license · PNG, JPG, WebP up to 10MB"
                  onUpload={(file) => {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                      setKycDocument(reader.result as string);
                      if (fieldErrors.kycDocument) {
                        setFieldErrors((p) => ({ ...p, kycDocument: undefined }));
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                  onRemove={() => setKycDocument(undefined)}
                />
                {fieldErrors.kycDocument && (
                  <p role="alert" className="text-xs font-medium text-destructive-text">
                    {fieldErrors.kycDocument}
                  </p>
                )}
              </div>
            </fieldset>
          </div>

          <Button
            type="submit"
            size="lg"
            loading={isSubmitting}
            className="h-11 w-full gap-2 rounded-xl text-sm font-semibold"
            disabled={isSubmitting}
          >
            {!isSubmitting && <FileText className="size-4" aria-hidden="true" />}
            {isSubmitting ? "Submitting application…" : "Submit Application"}
          </Button>
        </form>
      </Card>

      {/* Requirements */}
      <Card className="gap-0 rounded-2xl border-border/70 p-4 sm:p-5 dark:border-white/[0.08]">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Eligibility requirements
        </p>
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {[
            "Active account in good standing",
            "Valid government KYC document",
            "Business or marketing background",
            "Admin approval (2–3 business days)",
          ].map((req) => (
            <li
              key={req}
              className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-muted/25 px-3 py-2.5 text-xs font-medium text-foreground/90 sm:text-sm dark:border-white/[0.06] dark:bg-white/[0.02]"
            >
              <Icon3D
                icon={Check}
                variant="success"
                size="xs"
                className="size-6 rounded-lg"
                iconClassName="size-3.5"
                strokeWidth={2.75}
              />
              <span>{req}</span>
            </li>
          ))}
        </ul>
      </Card>
    </PageContainer>
  );
}
