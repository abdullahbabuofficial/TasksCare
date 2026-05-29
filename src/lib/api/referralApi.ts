import { getSupabaseBrowserClient } from "./supabaseClient";

export interface ReferralCommissionSettings {
  level1_pct: number;
  level2_pct: number;
  level3_pct: number;
  referral_enabled?: boolean;
  level2_enabled?: boolean;
  level3_enabled?: boolean;
  fraud_detection?: boolean;
}

export interface AdminTopReferrer {
  referrerId: string;
  name: string;
  email: string;
  referrals: number;
  commissionUsd: number;
}

export interface AdminReferralOverview {
  totalReferrals: number;
  activeReferrers: number;
  totalCommissionUsd: number;
  level1Count: number;
  level2Count: number;
  level3Count: number;
  profilesWithReferredBy: number;
  missingMaterializedRows: number;
  duplicateRelationshipGroups: number;
  orphanReferralRows: number;
  topReferrers: AdminTopReferrer[];
}

export interface AdminReferralDirectoryRow {
  referralId: string;
  userId: string;
  userName: string;
  userEmail: string;
  referrerId: string;
  referrerName: string;
  referrerEmail: string;
  level: number;
  joinedDate: string;
  earningsFromUser: number;
  commissionsPaid: number;
}

type ReferralSettingsRow = {
  key: string;
  value: string;
};

type AdminReferralOverviewRow = {
  total_referrals: number;
  active_referrers: number;
  total_commission_usd: number;
  level1_count: number;
  level2_count: number;
  level3_count: number;
  profiles_with_referred_by: number;
  missing_materialized_rows: number;
  duplicate_relationship_groups: number;
  orphan_referral_rows: number;
  top_referrers: Array<{
    referrer_id: string;
    name: string;
    email: string;
    referrals: number;
    commission_usd: number;
  }> | null;
};

type AdminReferralDirectoryRpcRow = {
  referral_id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  referrer_id: string;
  referrer_name: string;
  referrer_email: string;
  level: number;
  joined_date: string;
  earnings_from_user: number;
  commissions_paid: number;
};

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value == null) return fallback;
  return value !== "false";
}

function parseNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function assertPct(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`${label} must be between 0 and 100`);
  }
}

export async function loadReferralCommissionSettings(): Promise<ReferralCommissionSettings> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("platform_settings")
    .select("key, value")
    .in("key", [
      "referral_level1_pct",
      "referral_level2_pct",
      "referral_level3_pct",
      "referral_enabled",
      "referral_level2_enabled",
      "referral_level3_enabled",
      "referral_fraud_detection",
    ]);

  if (error || !data) {
    return {
      level1_pct: 20,
      level2_pct: 5,
      level3_pct: 2,
      referral_enabled: true,
      level2_enabled: true,
      level3_enabled: true,
      fraud_detection: true,
    };
  }

  const map = Object.fromEntries(
    (data as ReferralSettingsRow[]).map((row) => [row.key, row.value]),
  );

  return {
    level1_pct: parseNumber(map.referral_level1_pct, 20),
    level2_pct: parseNumber(map.referral_level2_pct, 5),
    level3_pct: parseNumber(map.referral_level3_pct, 2),
    referral_enabled: parseBoolean(map.referral_enabled, true),
    level2_enabled: parseBoolean(map.referral_level2_enabled, true),
    level3_enabled: parseBoolean(map.referral_level3_enabled, true),
    fraud_detection: parseBoolean(map.referral_fraud_detection, true),
  };
}

export async function saveReferralCommissionSettings(
  settings: ReferralCommissionSettings,
): Promise<ReferralCommissionSettings> {
  assertPct(settings.level1_pct, "Level 1 commission");
  assertPct(settings.level2_pct, "Level 2 commission");
  assertPct(settings.level3_pct, "Level 3 commission");

  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("admin_update_referral_settings", {
    p_level1_pct: settings.level1_pct,
    p_level2_pct: settings.level2_pct,
    p_level3_pct: settings.level3_pct,
    p_referral_enabled: settings.referral_enabled ?? true,
    p_level2_enabled: settings.level2_enabled ?? true,
    p_level3_enabled: settings.level3_enabled ?? true,
    p_fraud_detection: settings.fraud_detection ?? true,
  });

  if (error) throw new Error(error.message);

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return settings;

  return {
    level1_pct: Number(row.level1_pct ?? settings.level1_pct),
    level2_pct: Number(row.level2_pct ?? settings.level2_pct),
    level3_pct: Number(row.level3_pct ?? settings.level3_pct),
    referral_enabled: Boolean(row.referral_enabled ?? settings.referral_enabled ?? true),
    level2_enabled: Boolean(row.level2_enabled ?? settings.level2_enabled ?? true),
    level3_enabled: Boolean(row.level3_enabled ?? settings.level3_enabled ?? true),
    fraud_detection: Boolean(row.fraud_detection ?? settings.fraud_detection ?? true),
  };
}

export async function fetchAdminReferralOverview(): Promise<AdminReferralOverview> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("admin_referral_overview");
  if (error) throw new Error(error.message);

  const row = (Array.isArray(data) ? data[0] : data) as AdminReferralOverviewRow | null;
  if (!row) {
    return {
      totalReferrals: 0,
      activeReferrers: 0,
      totalCommissionUsd: 0,
      level1Count: 0,
      level2Count: 0,
      level3Count: 0,
      profilesWithReferredBy: 0,
      missingMaterializedRows: 0,
      duplicateRelationshipGroups: 0,
      orphanReferralRows: 0,
      topReferrers: [],
    };
  }

  return {
    totalReferrals: Number(row.total_referrals ?? 0),
    activeReferrers: Number(row.active_referrers ?? 0),
    totalCommissionUsd: Number(row.total_commission_usd ?? 0),
    level1Count: Number(row.level1_count ?? 0),
    level2Count: Number(row.level2_count ?? 0),
    level3Count: Number(row.level3_count ?? 0),
    profilesWithReferredBy: Number(row.profiles_with_referred_by ?? 0),
    missingMaterializedRows: Number(row.missing_materialized_rows ?? 0),
    duplicateRelationshipGroups: Number(row.duplicate_relationship_groups ?? 0),
    orphanReferralRows: Number(row.orphan_referral_rows ?? 0),
    topReferrers: (row.top_referrers ?? []).map((referrer) => ({
      referrerId: referrer.referrer_id,
      name: referrer.name || "User",
      email: referrer.email || "",
      referrals: Number(referrer.referrals ?? 0),
      commissionUsd: Number(referrer.commission_usd ?? 0),
    })),
  };
}

export async function fetchAdminReferralDirectory(
  search = "",
  limit = 100,
): Promise<AdminReferralDirectoryRow[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("admin_referral_directory", {
    p_search: search.trim() || null,
    p_limit: limit,
  });
  if (error) throw new Error(error.message);

  return ((data ?? []) as AdminReferralDirectoryRpcRow[]).map((row) => ({
    referralId: row.referral_id,
    userId: row.user_id,
    userName: row.user_name || "User",
    userEmail: row.user_email || "",
    referrerId: row.referrer_id,
    referrerName: row.referrer_name || "User",
    referrerEmail: row.referrer_email || "",
    level: Number(row.level ?? 0),
    joinedDate: row.joined_date,
    earningsFromUser: Number(row.earnings_from_user ?? 0),
    commissionsPaid: Number(row.commissions_paid ?? 0),
  }));
}
