import { useEffect, useState } from "react";
import { User, Phone, MapPin, Calendar, FileText } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { UploadProof } from "../../components/UploadProof";
import { toast } from "sonner";

export interface KYCFormSubmission {
  fullName: string;
  phone: string;
  dateOfBirth: string;
  gender: string;
  address: string;
  city: string;
  country: string;
  documentType: string;
  hasDocumentPhoto: boolean;
  hasSelfiePhoto: boolean;
  /** Storage URL of the NID/document photo */
  nidUrl?: string;
  /** Storage URL of the selfie photo */
  selfieUrl?: string;
  /** Local data URL captured before the account is created. Uploaded after sign-in. */
  documentPhotoDataUrl?: string;
  /** Local data URL captured before the account is created. Uploaded after sign-in. */
  selfiePhotoDataUrl?: string;
}

interface KYCFormProps {
  initialFullName?: string;
  onComplete?: (data?: KYCFormSubmission) => Promise<void> | void;
}

export function KYCForm({ initialFullName, onComplete }: KYCFormProps) {
  const [formData, setFormData] = useState({
    fullName: initialFullName?.trim() ?? "",
    phone: "",
    dateOfBirth: "",
    gender: "",
    address: "",
    city: "",
    country: "Bangladesh",
    documentType: "",
  });
  const [documentPhoto, setDocumentPhoto] = useState<string | undefined>();
  const [selfiePhoto, setSelfiePhoto] = useState<string | undefined>();
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!initialFullName?.trim()) return;
    setFormData((current) => {
      if (current.fullName.trim()) return current;
      return { ...current, fullName: initialFullName.trim() };
    });
  }, [initialFullName]);

  const handleSubmit = async () => {
    if (!formData.fullName.trim() || !formData.phone.trim() || !formData.documentType || !documentPhoto) {
      toast.error("Please complete the required fields and upload your ID document");
      return;
    }

    setIsSubmitting(true);
    try {
      await onComplete?.({
        ...formData,
        fullName: formData.fullName.trim(),
        phone: formData.phone.trim(),
        address: formData.address.trim(),
        city: formData.city.trim(),
        country: formData.country.trim(),
        hasDocumentPhoto: Boolean(documentPhoto),
        hasSelfiePhoto: Boolean(selfiePhoto),
        documentPhotoDataUrl: documentPhoto,
        selfiePhotoDataUrl: selfiePhoto,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-screen">
      <Card className="w-full max-w-2xl p-8">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold">Complete Your Profile</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Please provide your information for KYC verification
          </p>
        </div>

        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="fullName">
                Full Name <span className="text-destructive">*</span>
              </Label>
              <div className="relative mt-2">
                <User className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="fullName"
                  placeholder="John Doe"
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="phone">
                Phone Number <span className="text-destructive">*</span>
              </Label>
              <div className="relative mt-2">
                <Phone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="phone"
                  placeholder="01XXXXXXXXX"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="pl-10"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="dateOfBirth">Date of Birth</Label>
              <div className="relative mt-2">
                <Calendar className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="dateOfBirth"
                  type="date"
                  value={formData.dateOfBirth}
                  onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="gender">Gender</Label>
              <Select value={formData.gender} onValueChange={(val) => setFormData({ ...formData, gender: val })}>
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="address">Address</Label>
            <div className="relative mt-2">
              <MapPin className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Textarea
                id="address"
                placeholder="Enter your full address"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="pl-10"
                rows={3}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="city">City</Label>
              <Input
                id="city"
                placeholder="Dhaka"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                className="mt-2"
              />
            </div>

            <div>
              <Label htmlFor="country">Country</Label>
              <Input
                id="country"
                value={formData.country}
                onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                className="mt-2"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="documentType">
              Document Type <span className="text-destructive">*</span>
            </Label>
            <Select value={formData.documentType} onValueChange={(val) => setFormData({ ...formData, documentType: val })}>
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="Select document type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nid">National ID (NID)</SelectItem>
                <SelectItem value="passport">Passport</SelectItem>
                <SelectItem value="driving">Driving License</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>
              ID Document Photo <span className="text-destructive">*</span>
            </Label>
            <p className="mb-2 text-xs text-muted-foreground">
              Upload a clear photo of your ID document
            </p>
            <UploadProof
              preview={documentPhoto}
              onUpload={(file) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                  setDocumentPhoto(reader.result as string);
                };
                reader.readAsDataURL(file);
              }}
              onRemove={() => setDocumentPhoto(undefined)}
            />
          </div>

          <div>
            <Label>Selfie with ID (Optional)</Label>
            <p className="mb-2 text-xs text-muted-foreground">
              Hold your ID next to your face
            </p>
            <UploadProof
              preview={selfiePhoto}
              onUpload={(file) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                  setSelfiePhoto(reader.result as string);
                };
                reader.readAsDataURL(file);
              }}
              onRemove={() => setSelfiePhoto(undefined)}
            />
          </div>

          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                toast.success("KYC skipped for now. You can submit documents later from your profile.");
                void onComplete?.();
              }}
              disabled={isSubmitting}
            >
              Skip for Now
            </Button>
            <Button className="flex-1 gap-2" onClick={() => void handleSubmit()} disabled={isSubmitting}>
              <FileText className="size-4" />
              {isSubmitting ? "Saving..." : "Submit KYC"}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
