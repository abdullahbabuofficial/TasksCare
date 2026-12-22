import type { AuthResponse } from "@supabase/supabase-js";
import { toast } from "sonner";
import { fetchJsonWithTimeout, safeDecodeURIComponent } from "@/lib/siteConfig";
import { getSupabaseBrowserClient } from "./supabaseClient";
import { authFetchHeaders, edgeAuthUrl, supabaseUrl } from "@/lib/supabase/config";
import { uploadImageToStorage } from "./mutationApi";

export interface PendingRegistrationDraft {
  fullName: string;
  email: string;
  password: string;
  referredBy?: string;
  registrationToken?: string;
}

const SESSION_REGISTER_DRAFT_KEY = "tc_register_draft";
const SESSION_REGISTRATION_TOKEN_KEY = "tc_auth_registration_token";
const SESSION_AUTH_FLOW_KEYS = [
  "tc_auth_registered_email",
  "tc_auth_email_verified",
  "tc_auth_reset_email",
  SESSION_REGISTER_DRAFT_KEY,
  SESSION_REGISTRATION_TOKEN_KEY,
] as const;

function readSessionValue(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeSessionValue(key: string, value: string): void {
  try {
    if (value) {
      sessionStorage.setItem(key, value);
    } else {
      sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors (private mode / restricted WebView).
  }
}

/** Persists the one-time registration token in sessionStorage only (never localStorage). */
export function saveRegistrationToken(token: string): void {
  writeSessionValue(SESSION_REGISTRATION_TOKEN_KEY, token.trim());
}

/** Reads the one-time registration token from sessionStorage. */
export function loadRegistrationToken(): string {
  return readSessionValue(SESSION_REGISTRATION_TOKEN_KEY).trim();
}

/** Removes the one-time registration token from sessionStorage. */
export function clearRegistrationToken(): void {
  writeSessionValue(SESSION_REGISTRATION_TOKEN_KEY, "");
}

/**
 * Loads non-sensitive pending registration draft metadata + session-scoped
 * `registrationToken` from `sessionStorage` only (never `localStorage`).
 */
export function loadPendingRegistration(): Partial<PendingRegistrationDraft> | null {
  const token = loadRegistrationToken();
  const rawDraft = readSessionValue(SESSION_REGISTER_DRAFT_KEY);
  let draft: Partial<PendingRegistrationDraft> = {};

  if (rawDraft) {
    try {
      const parsed = JSON.parse(rawDraft) as Record<string, unknown>;
      if (typeof parsed.fullName === "string") draft.fullName = parsed.fullName;
      if (typeof parsed.email === "string") draft.email = parsed.email;
      if (typeof parsed.inviteCode === "string" && parsed.inviteCode.trim()) {
        draft.referredBy = parsed.inviteCode.trim();
      } else if (typeof parsed.referredBy === "string" && parsed.referredBy.trim()) {
        draft.referredBy = parsed.referredBy.trim();
      }
    } catch {
      draft = {};
    }
  }

  if (token) {
    draft.registrationToken = token;
  }

  return Object.keys(draft).length > 0 ? draft : null;
}

/** Clears all auth-flow sessionStorage entries including `registrationToken`. */
export function clearAuthFlowStorage(): void {
  for (const key of SESSION_AUTH_FLOW_KEYS) {
    writeSessionValue(key, "");
  }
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
const KYC_OBJECT_URL_RE = /^\/storage\/v1\/object\/(?:public|authenticated|sign)\/kyc-documents\/([^?#]+)$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;

function getExpectedSupabaseOrigin(): string | null {
  try {
    return new URL(supabaseUrl).origin;
  } catch {
    return null;
  }
}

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
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed) || trimmed.includes("\\")) {
    return null;
  }

  let candidate = trimmed;
  if (trimmed.includes("://")) {
    try {
      const parsed = new URL(trimmed);
      const expectedOrigin = getExpectedSupabaseOrigin();
      if (
        (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
        !expectedOrigin ||
        parsed.origin !== expectedOrigin
      ) {
        return null;
      }
      const match = parsed.pathname.match(KYC_OBJECT_URL_RE);
      if (!match?.[1]) return null;
      const decoded = safeDecodeURIComponent(match[1]);
      if (!decoded || CONTROL_CHAR_RE.test(decoded) || decoded.includes("\\")) {
        return null;
      }
      candidate = decoded;
    } catch {
      return null;
    }
  } else {
    // Reject protocol-relative paths, scheme prefixes (javascript:, data:, etc.), and query/hash fragments.
    if (
      candidate.startsWith("//") ||
      candidate.startsWith("/\\") ||
      candidate.includes(":") ||
      candidate.includes("?") ||
      candidate.includes("#")
    ) {
      return null;
    }
    candidate = candidate.replace(/^\/+/, "");
    if (candidate.startsWith(`${KYC_BUCKET}/`)) {
      candidate = candidate.slice(KYC_BUCKET.length + 1);
    }
  }

  const segments = candidate.split("/").filter(Boolean);
  if (
    segments.length === 0 ||
    segments.some((segment) => segment === "." || segment === "..")
  ) {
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

export interface RegisterConfirmedAccountParams {
  email: string;
  password: string;
  fullName: string;
  role: "user" | "agent";
  phone?: string;
  address?: string;
  metadata?: Record<string, unknown>;
  referredBy?: string;
  registrationToken?: string;
}

export async function registerConfirmedAccount(
  params: RegisterConfirmedAccountParams,
): Promise<Record<string, unknown>> {
  const registrationToken =
    params.registrationToken?.trim() ||
    loadPendingRegistration()?.registrationToken ||
    "";

  const { response: registerResponse, data: registerData } = await fetchJsonWithTimeout(
    edgeAuthUrl("/auth/register-confirmed"),
    {
      method: "POST",
      headers: { ...authFetchHeaders },
      body: JSON.stringify({
        email: params.email,
        password: params.password,
        fullName: params.fullName,
        role: params.role,
        phone: params.phone,
        address: params.address,
        metadata: params.metadata,
        registrationToken,
        ...(params.referredBy ? { referredBy: params.referredBy } : {}),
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

  return registerData;
}

export async function completeSupabaseOnboarding(args: {
  registration: PendingRegistrationDraft;
  role: "user" | "agent";
  kyc?: KYCSubmissionDraft;
}): Promise<CompleteOnboardingResult> {
  const { registration, role, kyc } = args;
  const supabase = getSupabaseBrowserClient();
  const initialMetadata = buildOnboardingMetadata(registration, role, kyc);

  await registerConfirmedAccount({
    email: registration.email,
    password: registration.password,
    fullName: initialMetadata.full_name,
    role,
    phone: kyc?.phone,
    address: kyc?.address
      ? [kyc.address, kyc.city, kyc.country].filter(Boolean).join(", ")
      : undefined,
    metadata: initialMetadata,
    referredBy: registration.referredBy,
    registrationToken: registration.registrationToken,
  });

  clearRegistrationToken();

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
