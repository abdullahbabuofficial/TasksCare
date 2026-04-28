import { useState } from "react";
import { Shield, Building, Phone, Mail, FileText } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { UploadProof } from "../../components/UploadProof";
import { toast } from "sonner";
import { submitAgentUpgradeRequestRemote } from "@/lib/api/mutationApi";
import { uploadProofImageRemote } from "@/lib/api/supabaseStorage";

export function AgentUpgrade() {
  const [formData, setFormData] = useState({
    businessName: "",
    contactNumber: "",
    email: "",
    address: "",
    description: "",
  });
  const [kycDocument, setKycDocument] = useState<string | undefined>();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!formData.businessName || !formData.contactNumber || !kycDocument) {
      toast.error("Please fill all required fields and upload KYC document");
      return;
    }

    setIsSubmitting(true);
    try {
      const docUrl = kycDocument.startsWith("data:")
        ? await uploadProofImageRemote({
            dataUrl: kycDocument,
            bucket: "agent-upgrade-kyc",
            folder: "requests",
          })
        : kycDocument;

      await submitAgentUpgradeRequestRemote({
        business_name: formData.businessName.trim(),
        contact_number: formData.contactNumber.trim(),
        email: formData.email.trim() || undefined,
        address: formData.address.trim() || undefined,
        description: formData.description.trim() || undefined,
        kyc_document_url: docUrl,
      });

      toast.success("Agent upgrade request submitted! Awaiting admin approval.");
      setFormData({
        businessName: "",
        contactNumber: "",
        email: "",
        address: "",
        description: "",
      });
      setKycDocument(undefined);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to submit request";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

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
            {isSubmitting ? "Submitting..." : "Submit Application"}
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
