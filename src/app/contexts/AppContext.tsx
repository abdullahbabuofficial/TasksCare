import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from "react";
import type { AuthChangeEvent, Session, User as AuthUser } from "@supabase/supabase-js";
import { Currency } from "../components/CurrencyToggle";
import { UserRole } from "../components/BottomNav";
import {
  fetchAdminDailyStatsRemote,
  fetchAnnouncementsRemote,
  fetchAuditLogsRemote,
  fetchLeaderboardRemote,
  fetchNotificationsRemote,
  fetchProfilesRemote,
  fetchReferralsRemote,
  fetchSessionProfile,
  fetchScopedTransactionsRemote,
  fetchSubmissionsRemote,
  fetchUserStreakRemote,
  listTasksRemote,
  useSupabaseRemoteData,
  type AuditLogEntry,
  type DailyStat,
} from "@/lib/api/remoteData";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import { isNativeApp } from "@/lib/nativePlatform";
import { cleanupWebPushOnSignOut } from "@/lib/pushNotifications";
import { isAdminSubdomain } from "@/lib/siteUrl";
import { stripBasePath } from "@/lib/siteConfig";
import { normalizeReferralCodeInput } from "@/lib/referralCode";
import type { Announcement, LeaderboardData, ReferralNode, Submission, Task, Transaction, User } from "@/lib/models";
import {
  clearRegistrationToken,
  completeSupabaseOnboarding,
  saveRegistrationToken,
  type CompleteOnboardingResult,
  type KYCSubmissionDraft,
  type PendingRegistrationDraft,
} from "@/lib/api/auth";
import {
  clearAllNotificationsRemote,
  deleteMyPushTokensRemote,
  deleteNotificationRemote,
  loadPlatformSettingsMap,
  markAllNotificationsReadRemote,
  markNotificationReadRemote,
  submitAgentUpgradeRemote,
} from "@/lib/api/mutationApi";
import { setUsdToBdtRate } from "@/lib/money";
import { toast } from "sonner";

export type AuthStep =
  | "splash"
  | "login"
  | "register"
  | "otp"
  | "role-select"
  | "kyc"
  | "app";

// ✅ FIX #36: Shared notification type — syncs dropdown & full page
export interface AppNotification {
  id: string;
  type: "task" | "earning" | "referral" | "system" | "withdrawal" | "announcement" | "promotion";
  title: string;
  message: string;
  time: string;
  timeAgo: string;
  read: boolean;
  date: string;
  amount?: number;
  actionLabel?: string;
  actionTab?: string;
}

const initialNotifications: AppNotification[] = [];

type PendingRegistrationWithToken = PendingRegistrationDraft & {
  registrationToken?: string;
};

interface AppContextType {
  user: User;
  role: UserRole;
  currency: Currency;
  toggleCurrency: () => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  selectedTaskId: string | null;
  setSelectedTaskId: (id: string | null) => void;
  tasks: Task[];
  transactions: Transaction[];
  referrals: ReferralNode[];
  announcements: Announcement[];
  leaderboard: LeaderboardData;
  profiles: User[];
  submissions: Submission[];
  auditLogs: AuditLogEntry[];
  dailyStats: DailyStat[];
  userStreak: number;
  isDataLoading: boolean;
  // Auth flow
  authStep: AuthStep;
  setAuthStep: (step: AuthStep) => void;
  isAuthenticated: boolean;
  beginRegistration: (registration: PendingRegistrationDraft) => void;
  setRegistrationToken: (registrationToken?: string) => void;
  completeOnboarding: (kyc?: KYCSubmissionDraft) => Promise<CompleteOnboardingResult | undefined>;
  handleRegister: (role: "user" | "agent") => void;
  handleLogout: () => Promise<void>;
  pendingRole: "user" | "agent" | null;
  pendingRegistration: PendingRegistrationWithToken | null;
  // ✅ FIX #36: Shared notification state — synced across dropdown + full page
  notifications: AppNotification[];
  unreadCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;
  clearAllNotifications: () => void;
  /** Re-fetches all remote data (tasks, transactions, etc.) from Supabase. */
  refreshData: () => Promise<void>;
  /** Reload profile from Supabase after avatar/name updates */
  refreshProfile: () => Promise<void>;
  /** Reload tasks from Supabase (after admin/agent task changes) */
  refreshTasks: () => Promise<void>;
  /** Reload submissions (after new proof or moderation) */
  refreshSubmissions: () => Promise<void>;
  /** First Supabase auth sync finished (getSession + initial profile attempt). */
  authSessionResolved: boolean;
  /** Session exists but `profiles` row missing or unreadable (RLS / onboarding). */
  hasSessionWithoutProfile: boolean;
  remoteDataEnabled: boolean;
  /** Admin-controlled maintenance mode: when true, non-admins see a maintenance screen. */
  maintenanceMode: boolean;
  /** Admin-controlled: when false, public sign-up is disabled. */
  registrationEnabled: boolean;
  /** Last bulk remote fetch failed (e.g. timeout). */
  dataLoadError: string | null;
  clearDataLoadError: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

function normalizeRole(value: unknown): UserRole | null {
  if (value === "user" || value === "agent" || value === "admin") {
    return value;
  }
  return null;
}

function buildFallbackUser(role: UserRole): User {
  return {
    id: "",
    name: "",
    email: "",
    role,
    walletUSD: 0,
    walletBDT: 0,
    kycStatus: "pending",
    status: "active",
    joinedDate: new Date().toISOString().slice(0, 10),
    level: 1,
  };
}

/** Minimal user from Supabase Auth while `profiles` row is loading — avoids empty id / loading loops. */
function buildStubFromSession(su: AuthUser, stubRole: UserRole): User {
  const meta = su.user_metadata as Record<string, unknown> | undefined;
  const rawName = meta?.full_name;
  const name =
    typeof rawName === "string" && rawName.trim()
      ? rawName.trim()
      : (su.email?.split("@")[0] ?? "User");
  return {
    id: su.id,
    name,
    email: su.email ?? "",
    role: stubRole,
    walletUSD: 0,
    walletBDT: 0,
    kycStatus: "pending",
    status: "active",
    joinedDate: new Date().toISOString().slice(0, 10),
    level: 1,
  };
}

function resolveInitialAuthStep(): AuthStep {
  if (typeof window === "undefined") return "login";
  if (isAdminSubdomain()) return "login";

  const path = stripBasePath(window.location.pathname);
  switch (path) {
    case "/sign-in":
    case "/auth/login":
    case "/forgot-password":
    case "/forgot-password/verify":
      return "login";
    case "/sign-up":
    case "/auth/register":
      return "register";
    case "/verify":
    case "/auth/otp":
      return "otp";
    case "/choose-role":
    case "/auth/role-select":
      return "role-select";
    case "/onboarding":
    case "/auth/kyc":
      return "kyc";
    case "/auth":
    case "/auth/splash":
      return "splash";
    default:
      return isNativeApp() ? "splash" : "login";
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<UserRole>("user");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [activeTab, setActiveTab] = useState("home");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [authStep, setAuthStep] = useState<AuthStep>(resolveInitialAuthStep);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [pendingRole, setPendingRole] = useState<"user" | "agent" | null>(null);
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistrationWithToken | null>(null);
  // ✅ FIX #36: Single source of truth for notifications
  const [notifications, setNotifications] = useState<AppNotification[]>(initialNotifications);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [referrals, setReferrals] = useState<ReferralNode[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardData>({
    topEarners: [],
    topReferrers: [],
    topCompleters: [],
  });
  const [profiles, setProfiles] = useState<User[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [dailyStats, setDailyStats] = useState<DailyStat[]>([]);
  const [userStreak, setUserStreak] = useState(0);
  const [isDataLoading, setIsDataLoading] = useState(false);
  /** Set when VITE_USE_SUPABASE_DATA=true and a Supabase session + profile load succeeds. */
  const [remoteUser, setRemoteUser] = useState<User | null>(null);
  const [authSessionResolved, setAuthSessionResolved] = useState(false);
  const [hasSessionWithoutProfile, setHasSessionWithoutProfile] = useState(false);
  const [dataLoadError, setDataLoadError] = useState<string | null>(null);
  /** JWT-backed stub until `profiles` hydrates (real-time `remoteUser`). */
  const [sessionStubUser, setSessionStubUser] = useState<User | null>(null);
  /** Platform-wide toggles from platform_settings (admin-controlled). */
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [registrationEnabled, setRegistrationEnabled] = useState(true);

  const clearDataLoadError = useCallback(() => setDataLoadError(null), []);

  const pendingRegistrationRef = useRef<PendingRegistrationWithToken | null>(null);
  const isMountedRef = useRef(true);
  const inFlightAuthUserIdRef = useRef<string | null>(null);
  const hydratedAuthUserIdRef = useRef<string | null>(null);
  const inFlightDataKeyRef = useRef<string | null>(null);
  const lastHydratedDataKeyRef = useRef<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    pendingRegistrationRef.current = pendingRegistration;
  }, [pendingRegistration]);

  const AUTH_BOOTSTRAP_MAX_MS = 12_000;
  useEffect(() => {
    const t = window.setTimeout(() => {
      setAuthSessionResolved(true);
    }, AUTH_BOOTSTRAP_MAX_MS);
    return () => window.clearTimeout(t);
  }, []);

  // Apply the admin-configured USD→BDT rate so every BDT figure across the app
  // reflects the rate set in Admin → Currency (falls back to the default rate).
  useEffect(() => {
    if (!useSupabaseRemoteData) return;
    let cancelled = false;
    loadPlatformSettingsMap(["exchangeRate", "maintenanceMode", "newUserRegistration"])
      .then((settings) => {
        if (cancelled) return;
        const rate = parseFloat(settings.exchangeRate ?? "");
        if (Number.isFinite(rate) && rate > 0) setUsdToBdtRate(rate);
        setMaintenanceMode(settings.maintenanceMode === "true");
        // Defaults to enabled unless an admin explicitly turned it off.
        setRegistrationEnabled(settings.newUserRegistration !== "false");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    let isActive = true;
    const adminHost = isAdminSubdomain();

    const rejectNonAdminSession = async () => {
      await sb.auth.signOut();
      if (!isActive) {
        return;
      }
      inFlightAuthUserIdRef.current = null;
      hydratedAuthUserIdRef.current = null;
      inFlightDataKeyRef.current = null;
      lastHydratedDataKeyRef.current = null;
      setRemoteUser(null);
      setSessionStubUser(null);
      setHasSessionWithoutProfile(false);
      setIsAuthenticated(false);
      setRole("user");
      setAuthStep("login");
    };

    /** Admin dashboard is web-only; Capacitor APK must not host admin sessions. */
    const rejectAdminOnNativeApp = async () => {
      await sb.auth.signOut();
      if (!isActive) {
        return;
      }
      inFlightAuthUserIdRef.current = null;
      hydratedAuthUserIdRef.current = null;
      inFlightDataKeyRef.current = null;
      lastHydratedDataKeyRef.current = null;
      setRemoteUser(null);
      setSessionStubUser(null);
      setHasSessionWithoutProfile(false);
      setIsAuthenticated(false);
      setRole("user");
      setAuthStep("login");
      toast.error(
        "Admin access is not available in the mobile app. Sign in from the web admin dashboard on a desktop browser.",
        { duration: 8000 },
      );
    };

    const syncSessionState = async (
      session: Session | null,
      event?: AuthChangeEvent | "GET_SESSION",
    ) => {
      let skippedDuplicate = false;
      try {
        if (!isActive) {
          return;
        }

        if (!session?.user) {
          inFlightAuthUserIdRef.current = null;
          hydratedAuthUserIdRef.current = null;
          inFlightDataKeyRef.current = null;
          lastHydratedDataKeyRef.current = null;
          setRemoteUser(null);
          setSessionStubUser(null);
          setHasSessionWithoutProfile(false);
          setIsAuthenticated(false);
          setAuthStep((prev) => (prev === "app" ? "login" : prev));
          return;
        }

        const sessionUserId = session.user.id;
        setIsAuthenticated(true);
        if (!pendingRegistrationRef.current) {
          setAuthStep("app");
        }

        const metadataRole = normalizeRole(
          session.user.user_metadata?.role ?? session.user.app_metadata?.role,
        );

        if (adminHost && metadataRole !== "admin" && !useSupabaseRemoteData) {
          await rejectNonAdminSession();
          return;
        }

        if (isNativeApp() && metadataRole === "admin") {
          await rejectAdminOnNativeApp();
          return;
        }

        if (!useSupabaseRemoteData) {
          if (metadataRole) {
            setRole(metadataRole);
          }
          setRemoteUser(null);
          setSessionStubUser(null);
          setHasSessionWithoutProfile(false);
          return;
        }

        // Deduplicate back-to-back startup & refresh events (getSession +
        // INITIAL_SESSION + TOKEN_REFRESHED) for the same signed-in user without
        // clobbering the database-authoritative role (e.g. upgraded agents).
        if (event !== "USER_UPDATED") {
          if (inFlightAuthUserIdRef.current === sessionUserId) {
            skippedDuplicate = true;
            return;
          }
          if (hydratedAuthUserIdRef.current === sessionUserId) {
            return;
          }
        }

        if (metadataRole && hydratedAuthUserIdRef.current !== sessionUserId) {
          setRole(metadataRole);
        }

        inFlightAuthUserIdRef.current = sessionUserId;
        if (hydratedAuthUserIdRef.current !== sessionUserId) {
          const stubRole: UserRole = metadataRole ?? "user";
          setSessionStubUser((prev) =>
            prev && prev.id === sessionUserId && prev.role === stubRole
              ? prev
              : buildStubFromSession(session.user, stubRole),
          );
        }

        const profile = await fetchSessionProfile();
        if (inFlightAuthUserIdRef.current === sessionUserId) {
          inFlightAuthUserIdRef.current = null;
        }
        if (!isActive) {
          return;
        }

        if (adminHost && profile?.role !== "admin") {
          await rejectNonAdminSession();
          return;
        }

        if (profile?.role === "admin" && isNativeApp()) {
          await rejectAdminOnNativeApp();
          return;
        }

        if (profile) {
          if (profile.status === "suspended") {
            await sb.auth.signOut();
            if (!isActive) return;
            hydratedAuthUserIdRef.current = null;
            inFlightDataKeyRef.current = null;
            lastHydratedDataKeyRef.current = null;
            setRemoteUser(null);
            setSessionStubUser(null);
            setHasSessionWithoutProfile(false);
            setIsAuthenticated(false);
            setRole("user");
            setAuthStep("login");
            toast.error("Your account is suspended. Contact support.");
            return;
          }
          hydratedAuthUserIdRef.current = sessionUserId;
          setRemoteUser(profile);
          setRole(profile.role);
          setHasSessionWithoutProfile(false);
          setSessionStubUser(null);

          // Consume any pending referral code captured prior to OAuth sign-in.
          // Note: `guard_profile_sensitive_updates` prevents direct browser writes to
          // `profiles.referred_by`, and no client-callable referral-claim RPC is deployed
          // yet — so for fresh OAuth accounts with no `referred_by`, preserve the
          // normalized code in user_metadata best-effort without throwing, and always
          // clear localStorage so stale codes cannot leak across accounts.
          try {
            const rawPendingRef = localStorage.getItem("pending_referral_code");
            if (rawPendingRef) {
              const normalizedPendingRef = normalizeReferralCodeInput(rawPendingRef);
              localStorage.removeItem("pending_referral_code");

              if (
                !profile.referredBy &&
                normalizedPendingRef &&
                normalizedPendingRef !== profile.referralCode &&
                normalizedPendingRef !== profile.id
              ) {
                const provider =
                  typeof session.user.app_metadata?.provider === "string"
                    ? session.user.app_metadata.provider
                    : "";
                const createdAtMs = Date.parse(session.user.created_at ?? "");
                const isFreshOAuthSignup =
                  provider !== "" &&
                  provider !== "email" &&
                  Number.isFinite(createdAtMs) &&
                  Date.now() - createdAtMs <= 15 * 60 * 1000;
                const existingMetaRef = session.user.user_metadata?.pending_referral_code;

                if (isFreshOAuthSignup && existingMetaRef !== normalizedPendingRef) {
                  void sb.auth
                    .updateUser({
                      data: { pending_referral_code: normalizedPendingRef },
                    })
                    .catch(() => {});
                }
              }
            }
          } catch {
            // Storage may be unavailable in private browsing or restricted WebViews.
          }
        } else {
          hydratedAuthUserIdRef.current = null;
          setRemoteUser(null);
          setHasSessionWithoutProfile(true);
          setSessionStubUser(null);
        }
      } finally {
        if (isActive && !skippedDuplicate) {
          setAuthSessionResolved(true);
        }
      }
    };

    void sb.auth.getSession().then(({ data }) => {
      void syncSessionState(data.session, "GET_SESSION");
    });

    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((event, session) => {
      void syncSessionState(session, event);
    });

    return () => {
      isActive = false;
      inFlightAuthUserIdRef.current = null;
      subscription.unsubscribe();
    };
  }, []);

  const REMOTE_FETCH_MS = 45_000;
  const activeUserId = remoteUser?.id ?? sessionStubUser?.id ?? null;
  const activeScope: UserRole = remoteUser?.role ?? sessionStubUser?.role ?? role;

  // Fetch remote app data once per signed-in (userId, role) scope — deduplicating
  // sessionStubUser -> remoteUser hydration and cleaning up timers on unmount/completion.
  useEffect(() => {
    if (!useSupabaseRemoteData) return;
    if (!isAuthenticated) {
      inFlightDataKeyRef.current = null;
      lastHydratedDataKeyRef.current = null;
      setIsDataLoading(false);
      setDataLoadError(null);
      return;
    }
    if (!activeUserId) {
      return;
    }

    const fetchKey = `${activeUserId}:${activeScope}`;
    if (
      inFlightDataKeyRef.current === fetchKey ||
      lastHydratedDataKeyRef.current === fetchKey
    ) {
      return;
    }

    let active = true;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    inFlightDataKeyRef.current = fetchKey;

    setDataLoadError(null);
    setIsDataLoading(true);

    // Admin-only RPCs (admin_audit_logs, admin_daily_stats) are gated below
    // so non-admin sessions don't fire the call and get a noisy 400.
    const isAdminScope = activeScope === "admin";

    const batch = Promise.all([
      listTasksRemote().then((r) => { if (active && r !== null) setTasks(r); }),
      fetchNotificationsRemote().then((r) => { if (active && r !== null) setNotifications(r as AppNotification[]); }),
      fetchScopedTransactionsRemote(activeScope).then((r) => { if (active && r !== null) setTransactions(r); }),
      fetchReferralsRemote().then((r) => { if (active && r !== null) setReferrals(r); }),
      fetchAnnouncementsRemote().then((r) => { if (active && r !== null) setAnnouncements(r); }),
      fetchLeaderboardRemote().then((r) => { if (active && r !== null) setLeaderboard(r); }),
      fetchProfilesRemote(activeScope).then((r) => { if (active && r !== null) setProfiles(r); }),
      fetchSubmissionsRemote(activeScope, activeUserId).then((r) => { if (active && r !== null) setSubmissions(r); }),
      isAdminScope
        ? fetchAuditLogsRemote().then((r) => { if (active && r !== null) setAuditLogs(r); })
        : Promise.resolve(),
      isAdminScope
        ? fetchAdminDailyStatsRemote(30).then((r) => { if (active && r !== null) setDailyStats(r); })
        : Promise.resolve(),
      fetchUserStreakRemote().then((r) => { if (active && r !== null) setUserStreak(r); }),
    ]);

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(
        () =>
          reject(
            new Error(
              `Loading timed out after ${REMOTE_FETCH_MS / 1000}s. Check your connection and try again.`,
            ),
          ),
        REMOTE_FETCH_MS,
      );
    });

    Promise.race([batch, timeoutPromise])
      .then(() => {
        if (active) {
          lastHydratedDataKeyRef.current = fetchKey;
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setDataLoadError(err instanceof Error ? err.message : "Could not load data");
        }
      })
      .finally(() => {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
          timeoutId = undefined;
        }
        if (inFlightDataKeyRef.current === fetchKey) {
          inFlightDataKeyRef.current = null;
        }
        if (active) setIsDataLoading(false);
      });

    return () => {
      active = false;
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
        timeoutId = undefined;
      }
      if (inFlightDataKeyRef.current === fetchKey) {
        inFlightDataKeyRef.current = null;
      }
    };
  }, [isAuthenticated, activeUserId, activeScope]);

  /** Trigger a full data refresh from Supabase (call after any mutation). */
  const refreshData = useCallback(async () => {
    const u = remoteUser ?? sessionStubUser;
    if (!useSupabaseRemoteData || !u) return;
    const scope = u.role;
    const isAdminScope = scope === "admin";
    setDataLoadError(null);
    setIsDataLoading(true);
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const batch = Promise.all([
        listTasksRemote().then((r) => { if (isMountedRef.current && r !== null) setTasks(r); }),
        fetchNotificationsRemote().then((r) => { if (isMountedRef.current && r !== null) setNotifications(r as AppNotification[]); }),
        fetchScopedTransactionsRemote(scope).then((r) => { if (isMountedRef.current && r !== null) setTransactions(r); }),
        fetchReferralsRemote().then((r) => { if (isMountedRef.current && r !== null) setReferrals(r); }),
        fetchAnnouncementsRemote().then((r) => { if (isMountedRef.current && r !== null) setAnnouncements(r); }),
        fetchLeaderboardRemote().then((r) => { if (isMountedRef.current && r !== null) setLeaderboard(r); }),
        fetchProfilesRemote(scope).then((r) => { if (isMountedRef.current && r !== null) setProfiles(r); }),
        fetchSubmissionsRemote(scope, u.id).then((r) => { if (isMountedRef.current && r !== null) setSubmissions(r); }),
        isAdminScope
          ? fetchAuditLogsRemote().then((r) => { if (isMountedRef.current && r !== null) setAuditLogs(r); })
          : Promise.resolve(),
        isAdminScope
          ? fetchAdminDailyStatsRemote(30).then((r) => { if (isMountedRef.current && r !== null) setDailyStats(r); })
          : Promise.resolve(),
        fetchUserStreakRemote().then((r) => { if (isMountedRef.current && r !== null) setUserStreak(r); }),
      ]);
      await Promise.race([
        batch,
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error(`Loading timed out after ${REMOTE_FETCH_MS / 1000}s. Check your connection and try again.`)),
            REMOTE_FETCH_MS,
          );
        }),
      ]);
      lastHydratedDataKeyRef.current = `${u.id}:${scope}`;
    } catch (err: unknown) {
      if (isMountedRef.current) {
        setDataLoadError(err instanceof Error ? err.message : "Could not load data");
      }
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      if (isMountedRef.current) setIsDataLoading(false);
    }
  }, [remoteUser, sessionStubUser]);

  const user = useMemo(
    () => remoteUser ?? sessionStubUser ?? buildFallbackUser(role),
    [remoteUser, sessionStubUser, role],
  );

  const refreshProfile = useCallback(async () => {
    if (!useSupabaseRemoteData) return;
    const profile = await fetchSessionProfile();
    if (profile) {
      if (isNativeApp() && profile.role === "admin") {
        toast.error(
          "Admin access is not available in the mobile app. Use the web admin dashboard.",
          { duration: 8000 },
        );
        await getSupabaseBrowserClient().auth.signOut();
        return;
      }
      hydratedAuthUserIdRef.current = profile.id;
      setRemoteUser(profile);
      setRole(profile.role);
      setHasSessionWithoutProfile(false);
      setSessionStubUser(null);
    }
  }, []);

  const refreshTasks = useCallback(async () => {
    if (!useSupabaseRemoteData) return;
    const next = await listTasksRemote();
    if (next) setTasks(next);
  }, []);

  const refreshSubmissions = useCallback(async () => {
    if (!useSupabaseRemoteData) return;
    const scope = remoteUser?.role ?? sessionStubUser?.role ?? role;
    const uid = remoteUser?.id ?? sessionStubUser?.id;
    const next = await fetchSubmissionsRemote(scope, uid);
    if (next) setSubmissions(next);
  }, [remoteUser, sessionStubUser, role]);

  const refreshNotifications = useCallback(async () => {
    if (!useSupabaseRemoteData) return;
    const next = await fetchNotificationsRemote();
    if (next) setNotifications(next as AppNotification[]);
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const toggleCurrency = useCallback(() => {
    setCurrency((prev) => (prev === "USD" ? "BDT" : "USD"));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (useSupabaseRemoteData) {
      void markNotificationReadRemote(id).catch(() => {
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: false } : n)));
      });
    }
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (useSupabaseRemoteData) {
      void markAllNotificationsReadRemote().catch(() => {
        void refreshNotifications();
      });
    }
  }, [refreshNotifications]);

  const deleteNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (useSupabaseRemoteData) {
      void deleteNotificationRemote(id).catch(() => {
        void refreshNotifications();
      });
    }
  }, [refreshNotifications]);

  const clearAllNotifications = useCallback(() => {
    setNotifications([]);
    if (useSupabaseRemoteData) {
      void clearAllNotificationsRemote().catch(() => {
        void refreshNotifications();
      });
    }
  }, [refreshNotifications]);

  const beginRegistration = useCallback((registration: PendingRegistrationDraft) => {
    clearRegistrationToken();
    pendingRegistrationRef.current = registration;
    setPendingRole(null);
    setPendingRegistration(registration);
  }, []);

  const setRegistrationToken = useCallback((token?: string) => {
    const trimmed = typeof token === "string" && token.trim() ? token.trim() : undefined;
    if (trimmed) {
      saveRegistrationToken(trimmed);
    } else {
      clearRegistrationToken();
    }
    setPendingRegistration((prev) => {
      const base = prev ?? pendingRegistrationRef.current;
      if (!base) return prev;
      const next: PendingRegistrationWithToken = {
        ...base,
        registrationToken: trimmed,
      };
      pendingRegistrationRef.current = next;
      return next;
    });
  }, []);

  const completeOnboarding = useCallback(async (
    kyc?: KYCSubmissionDraft,
  ): Promise<CompleteOnboardingResult | undefined> => {
    const currentPending = pendingRegistrationRef.current ?? pendingRegistration;
    if (!currentPending) {
      throw new Error("Registration details are missing. Please start registration again.");
    }

    if (!pendingRole) {
      throw new Error("Please choose a role before completing onboarding.");
    }

    const requestedRole = pendingRole;
    const accountRole: "user" | "agent" = requestedRole === "agent" ? "user" : requestedRole;

    const onboardingResult = await completeSupabaseOnboarding({
      registration: currentPending,
      role: accountRole,
      kyc,
    });

    if (requestedRole === "agent") {
      try {
        await submitAgentUpgradeRemote({
          business_name: `${kyc?.fullName || currentPending.fullName}'s agent request`,
          contact_number: kyc?.phone || "Not provided",
          email: currentPending.email,
          address: [kyc?.address, kyc?.city, kyc?.country].filter(Boolean).join(", ") || undefined,
          description: "Requested agent upgrade during public onboarding.",
          kyc_document_url: kyc?.nidUrl ?? onboardingResult.kycNidUrl,
        });
        toast.success("Agent upgrade request submitted for admin review");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Account created, but agent request could not be submitted");
      }
    }

    setRole(accountRole);
    pendingRegistrationRef.current = null;
    setPendingRegistration(null);
    setPendingRole(null);
    try {
      localStorage.removeItem("pending_referral_code");
    } catch {
      // Storage may be unavailable in private browsing or restricted contexts.
    }
    setIsAuthenticated(true);
    setSelectedTaskId(null);
    setActiveTab("home");
    setAuthStep("app");
    return onboardingResult;
  }, [pendingRegistration, pendingRole]);

  const handleRegister = useCallback((selectedRole: "user" | "agent") => {
    setPendingRole(selectedRole);
    setAuthStep("kyc");
  }, []);

  const handleLogout = useCallback(async () => {
    if (isNativeApp()) {
      try {
        await deleteMyPushTokensRemote();
      } catch {
        // best-effort: still sign out
      }
    } else {
      try {
        await cleanupWebPushOnSignOut();
      } catch {
        // best-effort: still sign out
      }
    }
    try {
      await getSupabaseBrowserClient().auth.signOut();
    } catch (error) {
      console.error("Failed to sign out cleanly:", error);
    } finally {
      try {
        localStorage.removeItem("pending_referral_code");
      } catch {
        // Storage may be unavailable in private browsing or restricted contexts.
      }
      pendingRegistrationRef.current = null;
      clearRegistrationToken();
      inFlightAuthUserIdRef.current = null;
      hydratedAuthUserIdRef.current = null;
      inFlightDataKeyRef.current = null;
      lastHydratedDataKeyRef.current = null;
      setRemoteUser(null);
      setSessionStubUser(null);
      setHasSessionWithoutProfile(false);
      setRole("user");
      setPendingRegistration(null);
      setPendingRole(null);
      setIsAuthenticated(false);
      setSelectedTaskId(null);
      setActiveTab("home");
      setNotifications(initialNotifications);
      setTasks([]);
      setTransactions([]);
      setReferrals([]);
      setAnnouncements([]);
      setLeaderboard({
        topEarners: [],
        topReferrers: [],
        topCompleters: [],
      });
      setProfiles([]);
      setSubmissions([]);
      setAuditLogs([]);
      setDailyStats([]);
      setUserStreak(0);
      setAuthStep("login");
    }
  }, []);

  const contextValue = useMemo<AppContextType>(
    () => ({
      user,
      role,
      currency,
      toggleCurrency,
      activeTab,
      setActiveTab,
      selectedTaskId,
      setSelectedTaskId,
      tasks,
      transactions,
      referrals,
      announcements,
      leaderboard,
      profiles,
      submissions,
      auditLogs,
      dailyStats,
      userStreak,
      isDataLoading,
      authStep,
      setAuthStep,
      isAuthenticated,
      beginRegistration,
      setRegistrationToken,
      completeOnboarding,
      handleRegister,
      handleLogout,
      pendingRole,
      pendingRegistration,
      notifications,
      unreadCount,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      clearAllNotifications,
      refreshData,
      refreshProfile,
      refreshTasks,
      refreshSubmissions,
      authSessionResolved,
      hasSessionWithoutProfile,
      remoteDataEnabled: useSupabaseRemoteData,
      maintenanceMode,
      registrationEnabled,
      dataLoadError,
      clearDataLoadError,
    }),
    [
      user,
      role,
      currency,
      toggleCurrency,
      activeTab,
      selectedTaskId,
      tasks,
      transactions,
      referrals,
      announcements,
      leaderboard,
      profiles,
      submissions,
      auditLogs,
      dailyStats,
      userStreak,
      isDataLoading,
      authStep,
      isAuthenticated,
      beginRegistration,
      setRegistrationToken,
      completeOnboarding,
      handleRegister,
      handleLogout,
      pendingRole,
      pendingRegistration,
      notifications,
      unreadCount,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      clearAllNotifications,
      refreshData,
      refreshProfile,
      refreshTasks,
      refreshSubmissions,
      authSessionResolved,
      hasSessionWithoutProfile,
      maintenanceMode,
      registrationEnabled,
      dataLoadError,
      clearDataLoadError,
    ],
  );

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within AppProvider");
  }
  return context;
}
