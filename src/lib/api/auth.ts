import type { AuthResponse } from "@supabase/supabase-js";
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

function trimOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function buildOnboardingMetadata(
  registration: PendingRegistrationDraft,
  role: "user" | "agent",
  kyc?: KYCSubmissionDraft,
) {
  const fullName = trimOrNull(kyc?.fullName ?? "") ?? registration.fullName.trim();
  const kycSubmittedAt = kyc?.hasDocumentPhoto ? new Date().toISOString() : null;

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
    kyc_document_uploaded: Boolean(kyc?.hasDocumentPhoto),
    kyc_selfie_uploaded: Boolean(kyc?.hasSelfiePhoto),
    kyc_submitted_at: kycSubmittedAt,
    onboarding_completed_at: new Date().toISOString(),
  };
}

async function ensureAuthenticatedSession(
  registration: PendingRegistrationDraft,
  authResponse: AuthResponse,
): Promise<AuthResponse> {
  if (authResponse.data.session) {
    return authResponse;
  }

  const supabase = getSupabaseBrowserClient();
  const signInResult = await supabase.auth.signInWithPassword({
    email: registration.email,
    password: registration.password,
  });

  if (signInResult.error) {
    throw signInResult.error;
  }

  return signInResult;
}

export async function completeSupabaseOnboarding(args: {
  registration: PendingRegistrationDraft;
  role: "user" | "agent";
  kyc?: KYCSubmissionDraft;
}) {
  const { registration, role, kyc } = args;
  const supabase = getSupabaseBrowserClient();
  const metadata = buildOnboardingMetadata(registration, role, kyc);

  const registerResponse = await fetch(edgeAuthUrl("/auth/register-confirmed"), {
    method: "POST",
    headers: { ...authFetchHeaders },
    body: JSON.stringify({
      email: registration.email,
      password: registration.password,
      fullName: metadata.full_name,
      role,
      phone: kyc?.phone,
      address: kyc?.address ? [kyc.address, kyc.city, kyc.country].filter(Boolean).join(", ") : undefined,
      metadata,
      ...(registration.referredBy ? { referredBy: registration.referredBy } : {}),
    }),
  });

  const registerData = await registerResponse.json().catch(() => ({}));
  if (!registerResponse.ok) {
    throw new Error(registerData?.error || "Failed to create account");
  }

  const signInResult = await supabase.auth.signInWithPassword({
    email: registration.email,
    password: registration.password,
  });

  if (signInResult.error) {
    throw signInResult.error;
  }

  const authenticatedResult = await ensureAuthenticatedSession(registration, signInResult);
  const user = authenticatedResult.data.user ?? authenticatedResult.data.session?.user;

  if (!user) {
    throw new Error("Account was created, but the authenticated user could not be resolved.");
  }

  let kycNidUrl = kyc?.nidUrl;
  let kycSelfieUrl = kyc?.selfieUrl;

  if (kyc?.documentPhotoDataUrl) {
    kycNidUrl = await uploadImageToStorage("kyc-documents", `${user.id}/nid.jpg`, kyc.documentPhotoDataUrl);
  }

  if (kyc?.selfiePhotoDataUrl) {
    kycSelfieUrl = await uploadImageToStorage("kyc-documents", `${user.id}/selfie.jpg`, kyc.selfiePhotoDataUrl);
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
    const { error: profileError } = await supabase.from("profiles").update(profilePatch).eq("id", user.id);
    if (profileError) {
      throw profileError;
    }
  }

  const { error: metadataError } = await supabase.auth.updateUser({
    data: metadata,
  });

  if (metadataError) {
    throw metadataError;
  }

  return {
    auth: authenticatedResult,
    kycNidUrl,
    kycSelfieUrl,
  };
}
