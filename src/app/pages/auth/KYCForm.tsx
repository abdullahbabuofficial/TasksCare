import { useEffect, useMemo, useRef, useState } from "react";
import { User, Phone, MapPin, FileText, ArrowLeft } from "lucide-react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { AuthCardShell } from "../../components/AuthCardShell";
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
  onBack?: () => void;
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

export function KYCForm({ initialFullName, onBack, onComplete }: KYCFormProps) {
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
  const mountedRef = useRef(true);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const dobInputRef = useRef<HTMLInputElement>(null);
  const countryInputRef = useRef<HTMLInputElement>(null);
  const documentPhotoContainerRef = useRef<HTMLDivElement>(null);

  const isSubmitting = pendingAction !== null;
  const maxBirthDate = useMemo(() => getMaxBirthDate(), []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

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
      if (!mountedRef.current) return;
      if (typeof reader.result === "string") {
        void downscaleImageDataUrl(reader.result).then((optimized) => {
          if (!mountedRef.current) return;
          onLoaded(optimized);
        });
      } else {
        toast.error("Could not read that image file. Please try another.");
      }
    };
    reader.onerror = () => {
      if (mountedRef.current) {
        toast.error("Could not read that image file. Please try another.");
      }
    };
    reader.onabort = () => {
      if (mountedRef.current) {
        toast.error("Could not read that image file. Please try another.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (inFlightRef.current) return;

    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      focusFirstInvalid(nextErrors);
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
      if (mountedRef.current) {
        setPendingAction(null);
      }
    }
  };

  const handleSkip = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setPendingAction("skip");
    try {
      await onComplete?.();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not skip KYC right now. Please try again.",
      );
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setPendingAction(null);
      }
    }
  };

  return (
    <AuthCardShell maxWidth="2xl" stepLabel="Step 3 of 3">
      <div className="flex items-center justify-between gap-2">
        {onBack ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isSubmitting}
            onClick={onBack}
            className="-ml-2 min-h-11 gap-2 [@media(pointer:fine)]:min-h-9"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back
          </Button>
        ) : (
          <span />
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          loading={pendingAction === "skip"}
          disabled={isSubmitting}
          onClick={() => void handleSkip()}
          className="-mr-2 min-h-11 text-muted-foreground hover:text-foreground [@media(pointer:fine)]:min-h-9"
        >
          {pendingAction === "skip" ? "Skipping…" : "Skip for now"}
        </Button>
      </div>

      <div>
        <Badge
          variant="outline"
          className="mb-2.5 border-primary/25 bg-primary/5 px-2.5 py-0.5 text-[11px] font-medium text-primary"
        >
          Optional — you can also complete later
        </Badge>
        <h1 className="text-2xl font-semibold tracking-tight">Complete your profile</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Provide your details now for faster KYC verification, or skip and finish anytime from your profile.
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
              <Label htmlFor="fullName" className="text-sm font-medium">
                Full name{" "}
                <span className="text-destructive-text" aria-hidden="true">
                  *
                </span>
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
                  aria-required="true"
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
                  className={`h-11 pl-10 ${errors.fullName ? "border-destructive" : ""}`}
                />
              </div>
              {errors.fullName && (
                <p
                  id="fullName-error"
                  role="alert"
                  className="mt-1.5 text-xs text-destructive-text"
                >
                  {errors.fullName}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="phone" className="text-sm font-medium">
                Phone number{" "}
                <span className="text-destructive-text" aria-hidden="true">
                  *
                </span>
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
                  aria-required="true"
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
                  className={`h-11 pl-10 ${errors.phone ? "border-destructive" : ""}`}
                />
              </div>
              {errors.phone && (
                <p
                  id="phone-error"
                  role="alert"
                  className="mt-1.5 text-xs text-destructive-text"
                >
                  {errors.phone}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="dateOfBirth" className="text-sm font-medium">
                Date of birth
              </Label>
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
                  className={`h-11 appearance-none text-left ${errors.dateOfBirth ? "border-destructive" : ""}`}
                />
              </div>
              {errors.dateOfBirth && (
                <p
                  id="dateOfBirth-error"
                  role="alert"
                  className="mt-1.5 text-xs text-destructive-text"
                >
                  {errors.dateOfBirth}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="gender" className="text-sm font-medium">
                Gender
              </Label>
              <Select
                disabled={isSubmitting}
                value={formData.gender}
                onValueChange={(val) =>
                  setFormData({ ...formData, gender: val })
                }
              >
                <SelectTrigger id="gender" className="mt-2 h-11">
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
            <Label htmlFor="address" className="text-sm font-medium">
              Address
            </Label>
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
                className="pl-10"
                rows={3}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="city" className="text-sm font-medium">
                City
              </Label>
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
                className="mt-2 h-11"
              />
            </div>

            <div>
              <Label htmlFor="country" className="text-sm font-medium">
                Country
              </Label>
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
                className="mt-2 h-11"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="documentType" className="text-sm font-medium">
              Document type{" "}
              <span className="text-destructive-text" aria-hidden="true">
                *
              </span>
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
                aria-required="true"
                aria-invalid={Boolean(errors.documentType) || undefined}
                aria-describedby={
                  errors.documentType ? "documentType-error" : undefined
                }
                className={`mt-2 h-11 ${errors.documentType ? "border-destructive" : ""}`}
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
                className="mt-1.5 text-xs text-destructive-text"
              >
                {errors.documentType}
              </p>
            )}
          </div>

          <div ref={documentPhotoContainerRef}>
            <p id="kyc-nid-front-label" className="text-sm font-medium leading-none">
              ID document photo{" "}
              <span className="text-destructive-text" aria-hidden="true">
                *
              </span>
            </p>
            <p id="kyc-nid-front-help" className="mb-2 mt-1 text-xs text-muted-foreground">
              Upload a clear photo of your ID document
            </p>
            <UploadProof
              inputId="kyc-nid-front"
              title="Upload ID document"
              dropLabel="Tap to take or choose a clear front photo"
              description="PNG, JPG, WebP, or HEIC up to 10MB"
              previewAlt="Uploaded ID document preview"
              preview={documentPhoto}
              invalid={Boolean(errors.documentPhoto)}
              ariaDescribedBy={
                errors.documentPhoto
                  ? "kyc-nid-front-label kyc-nid-front-help kyc-nid-front-error"
                  : "kyc-nid-front-label kyc-nid-front-help"
              }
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
                className="mt-1.5 text-xs text-destructive-text"
              >
                {errors.documentPhoto}
              </p>
            )}
          </div>

          <div>
            <p id="kyc-selfie-label" className="text-sm font-medium leading-none">
              Selfie with ID{" "}
              <span className="text-xs font-normal text-muted-foreground">(optional)</span>
            </p>
            <p id="kyc-selfie-help" className="mb-2 mt-1 text-xs text-muted-foreground">
              Hold your ID next to your face
            </p>
            <UploadProof
              inputId="kyc-selfie"
              title="Upload selfie with ID"
              dropLabel="Tap to take or choose a clear selfie holding your ID"
              description="PNG, JPG, WebP, or HEIC up to 10MB"
              previewAlt="Uploaded selfie preview"
              preview={selfiePhoto}
              ariaDescribedBy="kyc-selfie-label kyc-selfie-help"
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
              {pendingAction === "skip" ? "Skipping…" : "Skip for now"}
            </Button>
            <Button
              type="submit"
              className="h-11 w-full gap-2 font-semibold sm:flex-1"
              loading={pendingAction === "submit"}
              disabled={isSubmitting}
            >
              {pendingAction !== "submit" && (
                <FileText className="size-4" aria-hidden="true" />
              )}
              {pendingAction === "submit" ? "Saving…" : "Submit KYC"}
            </Button>
          </div>
        </fieldset>
      </form>
    </AuthCardShell>
  );
}
