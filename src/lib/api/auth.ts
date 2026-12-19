import type { AuthResponse } from "@supabase/supabase-js";
import { toast } from "sonner";
import { fetchJsonWithTimeout, safeDecodeURIComponent } from "@/lib/siteConfig";
import { getSupabaseBrowserClient } from "./supabaseClient";
import { authFetchHeaders, edgeAuthUrl } from "@/lib/supabase/config";
import { uploadImageToStorage } from "./mutationApi";

export interface PendingRegistrationDraft {
  fullName: string;
  email: string;
  password: string;
  referredBy?: string;
}

export interface KYCSubmissionDraft {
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
  /** Public URL of the uploaded NID/document photo (Supabase Storage) */
  nidUrl?: string;
  /** Public URL of the uploaded selfie photo (Supabase Storage) */
  selfieUrl?: string;
  /** Local data URL captured during pre-account onboarding. Uploaded after sign-in. */
  documentPhotoDataUrl?: string;
  /** Local data URL captured during pre-account onboarding. Uploaded after sign-in. */
  selfiePhotoDataUrl?: string;
}

export interface CompleteOnboardingResult {
  auth: AuthResponse;
  kycNidUrl?: string;
  kycSelfieUrl?: string;
  accountCreated: true;
  kycIncomplete: boolean;
  warning?: string;
}

const KYC_BUCKET = "kyc-documents";
const KYC_OBJECT_URL_RE = /\/storage\/v1\/object\/(?:public|authenticated|sign)\/kyc-documents\/([^?#]+)/;

function trimOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function buildOnboardingMetadata(
  registration: PendingRegistrationDraft,
  role: "user" | "agent",
  kyc?: KYCSubmissionDraft,
  uploaded?: { hasDocument: boolean; hasSelfie: boolean },
) {
  const fullName = trimOrNull(kyc?.fullName ?? "") ?? registration.fullName.trim();
  const hasDocument = uploaded?.hasDocument ?? Boolean(kyc?.hasDocumentPhoto);
  const hasSelfie = uploaded?.hasSelfie ?? Boolean(kyc?.hasSelfiePhoto);
  const kycSubmittedAt = hasDocument ? new Date().toISOString() : null;

  return {
    full_name: fullName,
    role,
    phone: trimOrNull(kyc?.phone ?? ""),
    date_of_birth: trimOrNull(kyc?.dateOfBirth ?? ""),
    gender: trimOrNull(kyc?.gender ?? ""),
    address: trimOrNull(kyc?.address ?? ""),
    city: trimOrNull(kyc?.city ?? ""),
    country: trimOrNull(kyc?.country ?? ""),
    document_type: trimOrNull(kyc?.documentType ?? ""),
    kyc_document_uploaded: hasDocument,
    kyc_selfie_uploaded: hasSelfie,
    kyc_submitted_at: kycSubmittedAt,
    onboarding_completed_at: new Date().toISOString(),
  };
}

function extractKycObjectPath(pathOrUrl: string): string | null {
  const trimmed = pathOrUrl.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (trimmed.includes("://")) {
    try {
      const parsed = new URL(trimmed);
      const match = parsed.pathname.match(KYC_OBJECT_URL_RE);
      if (!match?.[1]) return null;
      const decoded = safeDecodeURIComponent(match[1]);
      if (!decoded) return null;
      candidate = decoded;
    } catch {
      return null;
    }
  } else {
    if (candidate.startsWith("//") || candidate.startsWith("/\\")) return null;
    candidate = candidate.replace(/^\/+/, "");
  }

  const segments = candidate.split("/").filter(Boolean);
  if (segments.length === 0 || segments.some((segment) => segment === "..")) {
    return null;
  }
  return segments.join("/");
}

/**
 * Generates a short-lived signed URL for an object stored in the private
 * `kyc-documents` bucket, accepting either a raw object path (`<uid>/nid.jpg`)
 * or an existing Supabase Storage URL.
 */
export async function createKycSignedUrl(
  pathOrUrl: string,
  expiresInSeconds = 3600,
): Promise<string | null> {
  const objectPath = extractKycObjectPath(pathOrUrl);
  if (!objectPath) return null;

  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.storage
    .from(KYC_BUCKET)
    .createSignedUrl(objectPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    console.error("[auth] Failed to create KYC signed URL:", error);
    return null;
  }
  return data.signedUrl;
}

export async function completeSupabaseOnboarding(args: {
  registration: PendingRegistrationDraft;
  role: "user" | "agent";
  kyc?: KYCSubmissionDraft;
}): Promise<CompleteOnboardingResult> {
  const { registration, role, kyc } = args;
  const supabase = getSupabaseBrowserClient();
  const initialMetadata = buildOnboardingMetadata(registration, role, kyc);

  const { response: registerResponse, data: registerData } = await fetchJsonWithTimeout(
    edgeAuthUrl("/auth/register-confirmed"),
    {
      method: "POST",
      headers: { ...authFetchHeaders },
      body: JSON.stringify({
        email: registration.email,
        password: registration.password,
        fullName: initialMetadata.full_name,
        role,
        phone: kyc?.phone,
        address: kyc?.address
          ? [kyc.address, kyc.city, kyc.country].filter(Boolean).join(", ")
          : undefined,
        metadata: initialMetadata,
        ...(registration.referredBy ? { referredBy: registration.referredBy } : {}),
      }),
    },
  );

  if (!registerResponse.ok) {
    const message =
      typeof registerData.error === "string" && registerData.error.trim()
        ? registerData.error
        : "Failed to create account";
    throw new Error(message);
  }

  const signInResult = await supabase.auth.signInWithPassword({
    email: registration.email,
    password: registration.password,
  });

  if (signInResult.error) {
    throw signInResult.error;
  }

  const user = signInResult.data.session?.user ?? signInResult.data.user;
  if (!signInResult.data.session || !user) {
    throw new Error("Account was created, but the authenticated session could not be established.");
  }

  // Account creation is now committed. Subsequent KYC uploads and profile/metadata
  // updates run best-effort so a transient upload failure does not strand the user
  // in a broken re-registration loop.
  let kycNidUrl = kyc?.nidUrl;
  let kycSelfieUrl = kyc?.selfieUrl;
  let kycUploadFailed = false;
  let postCommitUpdateFailed = false;

  if (kyc?.documentPhotoDataUrl) {
    try {
      kycNidUrl = await uploadImageToStorage(
        KYC_BUCKET,
        `${user.id}/nid.jpg`,
        kyc.documentPhotoDataUrl,
      );
    } catch (error) {
      kycUploadFailed = true;
      console.error("[auth] KYC document upload failed after account creation:", error);
    }
  }

  if (kyc?.selfiePhotoDataUrl) {
    try {
      kycSelfieUrl = await uploadImageToStorage(
        KYC_BUCKET,
        `${user.id}/selfie.jpg`,
        kyc.selfiePhotoDataUrl,
      );
    } catch (error) {
      kycUploadFailed = true;
      console.error("[auth] KYC selfie upload failed after account creation:", error);
    }
  }

  // IMPORTANT: Do not upsert the whole profile row here. `/auth/register-confirmed`
  // already created `profiles` with `referral_code`, `referred_by`, and wallet fields.
  // A broad upsert from the browser can clear referral columns (depending on PostgREST
  // defaults) or trip `guard_profile_sensitive_updates` when fields appear to change.
  const profilePatch: Record<string, unknown> = {};
  if (kycNidUrl) profilePatch.kyc_nid_url = kycNidUrl;
  if (kycSelfieUrl) profilePatch.kyc_selfie_url = kycSelfieUrl;
  if (kyc?.phone) profilePatch.phone = kyc.phone;
  const addrLine = [kyc?.address, kyc?.city, kyc?.country].filter(Boolean).join(", ");
  if (addrLine) profilePatch.address = addrLine;

  if (Object.keys(profilePatch).length > 0) {
    try {
      const { error: profileError } = await supabase
        .from("profiles")
        .update(profilePatch)
        .eq("id", user.id);
      if (profileError) {
        postCommitUpdateFailed = true;
        console.error("[auth] Profile KYC patch failed after account creation:", profileError);
      }
    } catch (error) {
      postCommitUpdateFailed = true;
      console.error("[auth] Profile KYC patch threw after account creation:", error);
    }
  }

  const finalMetadata = buildOnboardingMetadata(registration, role, kyc, {
    hasDocument: Boolean(kycNidUrl || (kyc?.hasDocumentPhoto && !kyc?.documentPhotoDataUrl)),
    hasSelfie: Boolean(kycSelfieUrl || (kyc?.hasSelfiePhoto && !kyc?.selfiePhotoDataUrl)),
  });

  try {
    const { error: metadataError } = await supabase.auth.updateUser({
      data: finalMetadata,
    });
    if (metadataError) {
      postCommitUpdateFailed = true;
      console.error("[auth] Auth metadata update failed after account creation:", metadataError);
    }
  } catch (error) {
    postCommitUpdateFailed = true;
    console.error("[auth] Auth metadata update threw after account creation:", error);
  }

  let warning: string | undefined;
  if (kycUploadFailed) {
    warning = "Account created! Please finish uploading your KYC documents in Profile settings.";
    toast.warning(warning);
  } else if (postCommitUpdateFailed) {
    warning = "Account created! Please review and save your details in Profile settings.";
    toast.warning(warning);
  }

  return {
    auth: signInResult,
    kycNidUrl,
    kycSelfieUrl,
    accountCreated: true,
    kycIncomplete: kycUploadFailed,
    ...(warning ? { warning } : {}),
  };
}
