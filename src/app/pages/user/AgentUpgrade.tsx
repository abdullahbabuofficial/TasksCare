import { useState } from "react";
import { Shield, Building, Phone, Mail, FileText } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { UploadProof } from "../../components/UploadProof";
import { toast } from "sonner";
import { submitAgentUpgradeRemote, uploadImageToStorage } from "@/lib/api/mutationApi";
import { useApp } from "../../contexts/AppContext";

export function AgentUpgrade() {
  const { user } = useApp();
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
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit request");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 pb-20 md:pb-6">
        <Card className="p-8 text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-success/10">
            <Shield className="size-8 text-success" />
          </div>
          <h2 className="mb-2 font-semibold">Application Submitted!</h2>
          <p className="text-sm text-muted-foreground">
            Your agent upgrade request has been submitted. Admin will review it within 2–3 business days.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-20 md:pb-6">
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary to-primary-dark p-6 text-primary-foreground">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-white/20 p-3">
              <Shield className="size-8" />
            </div>
            <div>
              <h2 className="font-semibold">Upgrade to Agent</h2>
              <p className="text-sm opacity-90">Create tasks and grow your business</p>
            </div>
          </div>
        </div>

        <div className="p-6">
          <h3 className="mb-4 font-medium">Agent Benefits</h3>
          <div className="space-y-3">
            {[
              "Create unlimited tasks for your campaigns",
              "Access to task analytics and reports",
              "Direct communication with task workers",
              "Priority customer support",
              "Withdraw earnings from task ROI",
            ].map((benefit, idx) => (
              <div key={`benefit-${idx}-${benefit.substring(0, 30)}`} className="flex items-center gap-3">
                <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10">
                  <div className="size-2 rounded-full bg-success" />
                </div>
                <p className="text-sm text-muted-foreground">{benefit}</p>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <h3 className="mb-6 font-medium">Application Form</h3>
        <div className="space-y-4">
          <div>
            <Label htmlFor="businessName">
              Business/Company Name <span className="text-destructive">*</span>
            </Label>
            <div className="relative mt-2">
              <Building className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="businessName"
                placeholder="Enter business name"
                value={formData.businessName}
                onChange={(e) =>
                  setFormData({ ...formData, businessName: e.target.value })
                }
                className="pl-10"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="contactNumber">
              Contact Number <span className="text-destructive">*</span>
            </Label>
            <div className="relative mt-2">
              <Phone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="contactNumber"
                placeholder="01XXXXXXXXX"
                value={formData.contactNumber}
                onChange={(e) =>
                  setFormData({ ...formData, contactNumber: e.target.value })
                }
                className="pl-10"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="email">Business Email</Label>
            <div className="relative mt-2">
              <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                placeholder="business@example.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="pl-10"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="address">Business Address</Label>
            <Textarea
              id="address"
              placeholder="Enter full address"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="mt-2"
            />
          </div>

          <div>
            <Label htmlFor="description">Why do you want to become an agent?</Label>
            <Textarea
              id="description"
              placeholder="Tell us about your goals and how you plan to use the platform..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="mt-2"
              rows={4}
            />
          </div>

          <div>
            <Label>
              KYC Document <span className="text-destructive">*</span>
            </Label>
            <p className="mb-2 text-xs text-muted-foreground">
              Upload NID/Passport/Trade License
            </p>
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

          <Button className="w-full gap-2" onClick={handleSubmit} disabled={isSubmitting}>
            <FileText className="size-4" />
            {isSubmitting ? "Submitting…" : "Submit Application"}
          </Button>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 font-medium">Requirements</h3>
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>• Active user account in good standing</p>
          <p>• Valid KYC documentation</p>
          <p>• Business or marketing background preferred</p>
          <p>• Admin approval required (2-3 business days)</p>
        </div>
      </Card>
    </div>
  );
}
