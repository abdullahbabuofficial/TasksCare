import { useEffect, useMemo, useRef, useState } from "react";
import { User, Phone, MapPin, FileText } from "lucide-react";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { BrandLogo } from "../../components/BrandLogo";
import { ThemeToggleButton } from "../../components/ThemeToggleButton";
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

type FieldKey =
  | "fullName"
  | "phone"
  | "dateOfBirth"
  | "documentType"
  | "documentPhoto";

type FieldErrors = Partial<Record<FieldKey, string>>;

const FIELD_ORDER: FieldKey[] = [
  "fullName",
  "phone",
  "dateOfBirth",
  "documentType",
  "documentPhoto",
];

const PHONE_CHAR_REGEX = /^[+\d\s\-()]+$/;
const MAX_KYC_IMAGE_DIMENSION = 1600;
const KYC_JPEG_QUALITY = 0.85;

/**
 * Downscales oversized camera photos (> 1600px on longest edge) using an
 * offscreen canvas so mobile uploads stay fast and within memory limits.
 * Falls back transparently to the original data URL if canvas processing fails.
 */
function downscaleImageDataUrl(rawDataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    if (typeof Image === "undefined" || typeof document === "undefined") {
      resolve(rawDataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      const longest = Math.max(w, h);
      if (!w || !h || longest <= MAX_KYC_IMAGE_DIMENSION) {
        resolve(rawDataUrl);
        return;
      }
      const scale = MAX_KYC_IMAGE_DIMENSION / longest;
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));
      try {
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL("image/jpeg", KYC_JPEG_QUALITY);
        resolve(compressed && compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function parseIsoDate(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function isAtLeast18(
  dob: { year: number; month: number; day: number },
  today = new Date(),
): boolean {
  let age = today.getFullYear() - dob.year;
  const monthDiff = today.getMonth() + 1 - dob.month;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.day)) {
    age -= 1;
  }
  return age >= 18;
}

function getMaxBirthDate(today = new Date()): string {
  const year = today.getFullYear() - 18;
  const month = today.getMonth();
  const maxDayInMonth = new Date(year, month + 1, 0).getDate();
  const day = Math.min(today.getDate(), maxDayInMonth);
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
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
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pendingAction, setPendingAction] = useState<"skip" | "submit" | null>(
    null,
  );
  const inFlightRef = useRef(false);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const dobInputRef = useRef<HTMLInputElement>(null);
  const countryInputRef = useRef<HTMLInputElement>(null);
  const documentPhotoContainerRef = useRef<HTMLDivElement>(null);

  const isSubmitting = pendingAction !== null;
  const maxBirthDate = useMemo(() => getMaxBirthDate(), []);

  useEffect(() => {
    if (!initialFullName?.trim()) return;
    setFormData((current) => {
      if (current.fullName.trim()) return current;
      return { ...current, fullName: initialFullName.trim() };
    });
  }, [initialFullName]);

  const clearFieldError = (field: FieldKey) => {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const validate = (): FieldErrors => {
    const nextErrors: FieldErrors = {};

    if (!formData.fullName.trim()) {
      nextErrors.fullName = "Please enter your full name.";
    }

    const trimmedPhone = formData.phone.trim();
    const phoneDigits = trimmedPhone.replace(/\D/g, "");
    if (!trimmedPhone) {
      nextErrors.phone = "Please enter your phone number.";
    } else if (
      !PHONE_CHAR_REGEX.test(trimmedPhone) ||
      phoneDigits.length < 7 ||
      phoneDigits.length > 15
    ) {
      nextErrors.phone = "Please enter a valid phone number (at least 7 digits).";
    }

    if (formData.dateOfBirth) {
      const parsedDob = parseIsoDate(formData.dateOfBirth);
      if (!parsedDob || parsedDob.year < 1900) {
        nextErrors.dateOfBirth = "Please enter a valid date of birth.";
      } else if (!isAtLeast18(parsedDob)) {
        nextErrors.dateOfBirth = "You must be at least 18 years old to use TasksCare.";
      }
    }

    if (!formData.documentType) {
      nextErrors.documentType = "Please select a document type.";
    }

    if (!documentPhoto) {
      nextErrors.documentPhoto = "Please upload a clear photo of your ID document.";
    }

    return nextErrors;
  };

  const focusFirstInvalid = (nextErrors: FieldErrors) => {
    const firstInvalid = FIELD_ORDER.find((key) => Boolean(nextErrors[key]));
    if (!firstInvalid) return;
    if (firstInvalid === "documentPhoto") {
      documentPhotoContainerRef.current?.scrollIntoView({ block: "center" });
      document.getElementById("kyc-nid-front")?.focus({ preventScroll: true });
      return;
    }
    const target = document.getElementById(firstInvalid);
    target?.scrollIntoView({ block: "center" });
    target?.focus({ preventScroll: true });
  };

  const readImageFile = (file: File, onLoaded: (dataUrl: string) => void) => {
    if (inFlightRef.current) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        void downscaleImageDataUrl(reader.result).then((optimized) => {
          onLoaded(optimized);
        });
      } else {
        toast.error("Could not read that image file. Please try another.");
      }
    };
    reader.onerror = () => {
      toast.error("Could not read that image file. Please try another.");
    };
    reader.onabort = () => {
      toast.error("Could not read that image file. Please try another.");
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (inFlightRef.current) return;

    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      focusFirstInvalid(nextErrors);
      toast.error("Please fix the highlighted fields before submitting.");
      return;
    }

    setErrors({});
    inFlightRef.current = true;
    setPendingAction("submit");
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
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not submit KYC right now. Please try again.",
      );
    } finally {
      inFlightRef.current = false;
      setPendingAction(null);
    }
  };

  const handleSkip = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setPendingAction("skip");
    try {
      await onComplete?.();
      toast.success(
        "KYC skipped for now. You can submit documents later from your profile.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not skip KYC right now. Please try again.",
      );
    } finally {
      inFlightRef.current = false;
      setPendingAction(null);
    }
  };

  return (
    <div className="auth-screen flex-col items-stretch justify-start">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-[3px] focus:ring-ring/50"
      >
        Skip to main content
      </a>

      <header className="mx-auto flex w-full max-w-2xl shrink-0 items-center justify-between pb-3 sm:pb-6">
        <BrandLogo size="sm" />
        <ThemeToggleButton variant="outline" className="bg-card/80 backdrop-blur" />
      </header>

      <main id="main-content" tabIndex={-1} className="my-auto flex w-full justify-center focus:outline-none">
        <Card className="w-full max-w-2xl gap-4 p-4 sm:gap-6 sm:p-7">
        <div>
          <Badge
            variant="outline"
            className="mb-2.5 border-primary/25 bg-primary/5 px-2.5 py-0.5 text-[11px] font-medium text-primary"
          >
            Optional — you can also complete later
          </Badge>
          <h1 className="text-2xl font-semibold">Complete Your Profile</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Please provide your information for KYC verification
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit();
          }}
          noValidate
        >
          <fieldset
            disabled={isSubmitting}
            className="m-0 min-w-0 space-y-5 border-0 p-0 sm:space-y-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="fullName">
                  Full Name <span className="text-destructive">*</span>
                </Label>
                <div className="relative mt-2">
                  <User
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="fullName"
                    name="name"
                    placeholder="John Doe"
                    autoComplete="name"
                    autoCapitalize="words"
                    enterKeyHint="next"
                    aria-invalid={Boolean(errors.fullName) || undefined}
                    aria-describedby={errors.fullName ? "fullName-error" : undefined}
                    value={formData.fullName}
                    onChange={(e) => {
                      setFormData({ ...formData, fullName: e.target.value });
                      clearFieldError("fullName");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        phoneInputRef.current?.focus();
                      }
                    }}
                    className="h-11 pl-10 text-base lg:text-sm"
                  />
                </div>
                {errors.fullName && (
                  <p
                    id="fullName-error"
                    role="alert"
                    className="mt-1.5 text-xs text-destructive"
                  >
                    {errors.fullName}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="phone">
                  Phone Number <span className="text-destructive">*</span>
                </Label>
                <div className="relative mt-2">
                  <Phone
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    ref={phoneInputRef}
                    id="phone"
                    name="tel"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    enterKeyHint="next"
                    placeholder="01XXXXXXXXX"
                    aria-invalid={Boolean(errors.phone) || undefined}
                    aria-describedby={errors.phone ? "phone-error" : undefined}
                    value={formData.phone}
                    onChange={(e) => {
                      setFormData({ ...formData, phone: e.target.value });
                      clearFieldError("phone");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        dobInputRef.current?.focus();
                      }
                    }}
                    className="h-11 pl-10 text-base lg:text-sm"
                  />
                </div>
                {errors.phone && (
                  <p
                    id="phone-error"
                    role="alert"
                    className="mt-1.5 text-xs text-destructive"
                  >
                    {errors.phone}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="dateOfBirth">Date of Birth</Label>
                <div className="mt-2">
                  <Input
                    ref={dobInputRef}
                    id="dateOfBirth"
                    name="dateOfBirth"
                    type="date"
                    autoComplete="bday"
                    min="1900-01-01"
                    max={maxBirthDate}
                    aria-invalid={Boolean(errors.dateOfBirth) || undefined}
                    aria-describedby={
                      errors.dateOfBirth ? "dateOfBirth-error" : undefined
                    }
                    value={formData.dateOfBirth}
                    onChange={(e) => {
                      setFormData({ ...formData, dateOfBirth: e.target.value });
                      clearFieldError("dateOfBirth");
                    }}
                    className="h-11 text-base lg:text-sm"
                  />
                </div>
                {errors.dateOfBirth && (
                  <p
                    id="dateOfBirth-error"
                    role="alert"
                    className="mt-1.5 text-xs text-destructive"
                  >
                    {errors.dateOfBirth}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="gender">Gender</Label>
                <Select
                  disabled={isSubmitting}
                  value={formData.gender}
                  onValueChange={(val) =>
                    setFormData({ ...formData, gender: val })
                  }
                >
                  <SelectTrigger id="gender" className="mt-2 h-11 text-base lg:text-sm">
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
                <MapPin
                  className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <Textarea
                  id="address"
                  name="address"
                  autoComplete="street-address"
                  placeholder="Enter your full address"
                  value={formData.address}
                  onChange={(e) =>
                    setFormData({ ...formData, address: e.target.value })
                  }
                  className="pl-10 text-base lg:text-sm"
                  rows={3}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="city">City</Label>
                <Input
                  id="city"
                  name="city"
                  autoComplete="address-level2"
                  autoCapitalize="words"
                  enterKeyHint="next"
                  placeholder="Dhaka"
                  value={formData.city}
                  onChange={(e) =>
                    setFormData({ ...formData, city: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      countryInputRef.current?.focus();
                    }
                  }}
                  className="mt-2 h-11 text-base lg:text-sm"
                />
              </div>

              <div>
                <Label htmlFor="country">Country</Label>
                <Input
                  ref={countryInputRef}
                  id="country"
                  name="country"
                  autoComplete="country-name"
                  autoCapitalize="words"
                  enterKeyHint="done"
                  value={formData.country}
                  onChange={(e) =>
                    setFormData({ ...formData, country: e.target.value })
                  }
                  className="mt-2 h-11 text-base lg:text-sm"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="documentType">
                Document Type <span className="text-destructive">*</span>
              </Label>
              <Select
                disabled={isSubmitting}
                value={formData.documentType}
                onValueChange={(val) => {
                  setFormData({ ...formData, documentType: val });
                  clearFieldError("documentType");
                }}
              >
                <SelectTrigger
                  id="documentType"
                  aria-invalid={Boolean(errors.documentType) || undefined}
                  aria-describedby={
                    errors.documentType ? "documentType-error" : undefined
                  }
                  className="mt-2 h-11 text-base lg:text-sm"
                >
                  <SelectValue placeholder="Select document type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nid">National ID (NID)</SelectItem>
                  <SelectItem value="passport">Passport</SelectItem>
                  <SelectItem value="driving">Driving License</SelectItem>
                </SelectContent>
              </Select>
              {errors.documentType && (
                <p
                  id="documentType-error"
                  role="alert"
                  className="mt-1.5 text-xs text-destructive"
                >
                  {errors.documentType}
                </p>
              )}
            </div>

            <div ref={documentPhotoContainerRef}>
              <Label htmlFor="kyc-nid-front">
                ID Document Photo <span className="text-destructive">*</span>
              </Label>
              <p className="mb-2 text-xs text-muted-foreground">
                Upload a clear photo of your ID document
              </p>
              <UploadProof
                inputId="kyc-nid-front"
                title="Upload ID Document"
                dropLabel="Tap to take or choose a clear front photo"
                description="PNG, JPG, WebP, or HEIC up to 10MB"
                previewAlt="Uploaded ID document preview"
                preview={documentPhoto}
                invalid={Boolean(errors.documentPhoto)}
                onUpload={(file) => {
                  readImageFile(file, (dataUrl) => {
                    setDocumentPhoto(dataUrl);
                    clearFieldError("documentPhoto");
                  });
                }}
                onRemove={() => {
                  if (inFlightRef.current) return;
                  setDocumentPhoto(undefined);
                }}
              />
              {errors.documentPhoto && (
                <p
                  id="kyc-nid-front-error"
                  role="alert"
                  className="mt-1.5 text-xs text-destructive"
                >
                  {errors.documentPhoto}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="kyc-selfie">Selfie with ID (Optional)</Label>
              <p className="mb-2 text-xs text-muted-foreground">
                Hold your ID next to your face
              </p>
              <UploadProof
                inputId="kyc-selfie"
                title="Upload Selfie with ID"
                dropLabel="Tap to take or choose a clear selfie holding your ID"
                description="PNG, JPG, WebP, or HEIC up to 10MB"
                previewAlt="Uploaded selfie preview"
                preview={selfiePhoto}
                onUpload={(file) => {
                  readImageFile(file, (dataUrl) => {
                    setSelfiePhoto(dataUrl);
                  });
                }}
                onRemove={() => {
                  if (inFlightRef.current) return;
                  setSelfiePhoto(undefined);
                }}
              />
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full sm:flex-1"
                loading={pendingAction === "skip"}
                onClick={() => void handleSkip()}
                disabled={isSubmitting}
              >
                {pendingAction === "skip" ? "Skipping..." : "Skip for Now"}
              </Button>
              <Button
                type="submit"
                className="h-11 w-full gap-2 sm:flex-1"
                loading={pendingAction === "submit"}
                disabled={isSubmitting}
              >
                {pendingAction !== "submit" && (
                  <FileText className="size-4" aria-hidden="true" />
                )}
                {pendingAction === "submit" ? "Saving..." : "Submit KYC"}
              </Button>
            </div>
          </fieldset>
        </form>
        </Card>
      </main>

      <footer className="mx-auto w-full max-w-2xl shrink-0 pt-5 text-center text-xs text-muted-foreground sm:pt-6">
        © {new Date().getFullYear()} TasksCare. All rights reserved.
      </footer>
    </div>
  );
}
