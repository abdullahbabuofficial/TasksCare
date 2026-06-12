import { useState } from "react";
import {
  Shield,
  Building,
  Phone,
  Mail,
  FileText,
  CheckCircle2,
  Sparkles,
  BarChart3,
  Headset,
  Wallet,
  Users,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { UploadProof } from "../../components/UploadProof";
import { PageContainer } from "../../components/ui/page-container";
import { ListSurface } from "../../components/ui/list-row";
import { toast } from "sonner";
import { submitAgentUpgradeRemote, uploadImageToStorage } from "@/lib/api/mutationApi";
import { useApp } from "../../contexts/AppContext";
import type { LucideIcon } from "lucide-react";

const BENEFITS: { icon: LucideIcon; title: string; desc: string; color: string }[] = [
  { icon: Sparkles, title: "Unlimited tasks", desc: "Create as many task campaigns as you need", color: "bg-primary/10 text-primary" },
  { icon: BarChart3, title: "Analytics & reports", desc: "Track performance with detailed insights", color: "bg-success/10 text-success" },
  { icon: Users, title: "Worker communication", desc: "Direct messaging with task workers", color: "bg-accent/15 text-accent-foreground" },
  { icon: Headset, title: "Priority support", desc: "Faster responses from our team", color: "bg-warning/10 text-warning" },
  { icon: Wallet, title: "Withdraw ROI", desc: "Move task earnings to your wallet", color: "bg-info/10 text-info" },
];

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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async () => {
    if (!formData.businessName || !formData.contactNumber || !kycDocument) {
      toast.error("Please fill all required fields and upload KYC document");
      return;
    }
    setIsSubmitting(true);
    try {
      let kycUrl = kycDocument;
      if (kycDocument.startsWith("data:")) {
        kycUrl = await uploadImageToStorage(
          "kyc-documents",
          `upgrade/${user.id}-${Date.now()}.jpg`,
          kycDocument,
        );
      }
      await submitAgentUpgradeRemote({
        business_name: formData.businessName,
        contact_number: formData.contactNumber,
        email: formData.email,
        address: formData.address || undefined,
        description: formData.description || undefined,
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
        <Card className="rounded-2xl border-success/30 bg-success/5 p-8 text-center sm:p-10">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-success/15">
            <CheckCircle2 className="size-8 text-success" />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Submitted</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            Admin will review within 2–3 business days.
          </p>
          <Button className="mt-6" onClick={() => setActiveTab("home")}>
            Back to home
          </Button>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="form">
      {/* Benefits hero is the visual top — pure icon grid */}
      <Card className="overflow-hidden rounded-2xl border-border/60 p-0">
        <div className="flex items-center gap-3 bg-gradient-to-br from-primary via-primary/95 to-accent/85 p-5 text-primary-foreground">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
            <Shield className="size-5" strokeWidth={2.25} />
          </span>
          <p className="text-base font-semibold tracking-tight">Agent toolkit</p>
        </div>
        <div className="grid grid-cols-1 divide-y divide-border/60 sm:grid-cols-2 sm:divide-y-0 sm:[&>*:nth-child(odd)]:border-r sm:[&>*]:border-border/60">
          {BENEFITS.map((b) => {
            const Icon = b.icon;
            return (
              <div key={b.title} className="flex items-center gap-3 p-4">
                <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${b.color}`}>
                  <Icon className="size-4" strokeWidth={2.25} />
                </span>
                <p className="min-w-0 truncate text-sm font-medium">{b.title}</p>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Application Form */}
      <Card className="rounded-2xl border-border/60 p-5 sm:p-6">
        <div className="space-y-5">
          <div>
            <Label htmlFor="businessName" className="text-xs font-medium text-muted-foreground">
              Business name <span className="text-destructive">*</span>
            </Label>
            <div className="relative mt-2">
              <Building className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="businessName"
                placeholder="Business name"
                value={formData.businessName}
                onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                className="h-11 pl-10"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="contactNumber" className="text-xs font-medium text-muted-foreground">
              Contact <span className="text-destructive">*</span>
            </Label>
            <div className="relative mt-2">
              <Phone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="contactNumber"
                placeholder="01XXXXXXXXX"
                value={formData.contactNumber}
                onChange={(e) => setFormData({ ...formData, contactNumber: e.target.value })}
                className="h-11 pl-10"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="email" className="text-xs font-medium text-muted-foreground">
              Email
            </Label>
            <div className="relative mt-2">
              <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                placeholder="business@example.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="h-11 pl-10"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="address" className="text-xs font-medium text-muted-foreground">
              Address
            </Label>
            <Textarea
              id="address"
              placeholder="Full address"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="mt-2"
            />
          </div>

          <div>
            <Label htmlFor="description" className="text-xs font-medium text-muted-foreground">
              Why upgrade?
            </Label>
            <Textarea
              id="description"
              placeholder="Goals, use case…"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="mt-2"
              rows={3}
            />
          </div>

          <div>
            <Label className="text-xs font-medium text-muted-foreground">
              KYC document <span className="text-destructive">*</span>
            </Label>
            <UploadProof
              preview={kycDocument}
              onUpload={(file) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                  setKycDocument(reader.result as string);
                };
                reader.readAsDataURL(file);
              }}
              onRemove={() => setKycDocument(undefined)}
            />
          </div>

          <Button
            className="h-11 w-full gap-2 shadow-sm"
            onClick={handleSubmit}
            disabled={isSubmitting}
          >
            <FileText className="size-4" />
            {isSubmitting ? "Submitting…" : "Submit"}
          </Button>
        </div>
      </Card>

      {/* Requirements — visual list */}
      <ListSurface>
        {[
          "Active account in good standing",
          "Valid KYC document",
          "Business / marketing background",
          "Admin approval (2–3 days)",
        ].map((req) => (
          <div key={req} className="flex items-start gap-3 px-4 py-3">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
            <p className="text-sm">{req}</p>
          </div>
        ))}
      </ListSurface>
    </PageContainer>
  );
}
