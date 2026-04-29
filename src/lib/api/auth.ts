import type { AuthResponse } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "./supabaseClient";
import { authFetchHeaders, edgeAuthUrl } from "@/lib/supabase/config";

export interface PendingRegistrationDraft {
  fullName: string;
  email: string;
  password: string;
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
      kycNidUrl: kyc?.nidUrl,
      kycSelfieUrl: kyc?.selfieUrl,
      metadata,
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

  const profileData: Record<string, unknown> = {
    id: user.id,
    email: registration.email,
    full_name: metadata.full_name,
    role,
    kyc_status: "pending",
  };

  // Save optional KYC document URLs (populated when user uploads photos)
  if (kyc?.nidUrl) profileData.kyc_nid_url = kyc.nidUrl;
  if (kyc?.selfieUrl) profileData.kyc_selfie_url = kyc.selfieUrl;
  if (kyc?.phone) profileData.phone = kyc.phone;
  if (kyc?.address) profileData.address = [kyc.address, kyc.city, kyc.country].filter(Boolean).join(", ");

  const { error: profileError } = await supabase.from("profiles").upsert(profileData, {
    onConflict: "id",
  });

  if (profileError) {
    throw profileError;
  }

  const { error: metadataError } = await supabase.auth.updateUser({
    data: metadata,
  });

  if (metadataError) {
    throw metadataError;
  }

  return authenticatedResult;
}
