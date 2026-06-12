import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import type { Session, User as AuthUser } from "@supabase/supabase-js";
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
import { demoToolsEnabled } from "@/lib/appConfig";
import { isNativeApp } from "@/lib/nativePlatform";
import { isAdminSubdomain } from "@/lib/siteUrl";
import type { Announcement, LeaderboardData, ReferralNode, Submission, Task, Transaction, User } from "@/lib/models";
import {
  completeSupabaseOnboarding,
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

interface AppContextType {
  user: User;
  role: UserRole;
  currency: Currency;
  toggleCurrency: () => void;
  switchRole: (role: UserRole) => void;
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
  completeOnboarding: (kyc?: KYCSubmissionDraft) => Promise<void>;
  handleRegister: (role: "user" | "agent") => void;
  handleSkipAuth: () => void;
  handleLogout: () => Promise<void>;
  pendingRole: "user" | "agent" | null;
  pendingRegistration: PendingRegistrationDraft | null;
  // ✅ FIX #36: Shared notification state — synced across dropdown + full page
  notifications: AppNotification[];
  unreadCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;
  clearAllNotifications: () => void;
  /** Re-fetches all remote data (tasks, transactions, etc.) from Supabase. */
  refreshData: () => void;
  /** Reload profile from Supabase after avatar/name updates */
  refreshProfile: () => Promise<void>;
  /** Reload tasks from Supabase (after admin/agent task changes) */
  refreshTasks: () => Promise<void>;
  /** Reload submissions (after new proof or moderation) */
  refreshSubmissions: () => Promise<void>;
  /** First Supabase auth sync finished (getSession + initial profile attempt). */
  authSessionResolved: boolean;
  isDemoMode: boolean;
  /** Session exists but `profiles` row missing or unreadable (RLS / onboarding). */
  hasSessionWithoutProfile: boolean;
  remoteDataEnabled: boolean;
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

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<UserRole>("user");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [activeTab, setActiveTab] = useState("home");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [authStep, setAuthStep] = useState<AuthStep>("splash");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [pendingRole, setPendingRole] = useState<"user" | "agent" | null>(null);
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistrationDraft | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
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

  const clearDataLoadError = useCallback(() => setDataLoadError(null), []);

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
    loadPlatformSettingsMap(["exchangeRate"])
      .then((settings) => {
        if (cancelled) return;
        const rate = parseFloat(settings.exchangeRate ?? "");
        if (Number.isFinite(rate) && rate > 0) setUsdToBdtRate(rate);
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

    const syncSessionState = async (session: Session | null) => {
      try {
        if (!isActive) {
          return;
        }

        if (!session?.user) {
          setRemoteUser(null);
          setSessionStubUser(null);
          setHasSessionWithoutProfile(false);
          setIsAuthenticated(false);
          if (!isDemoMode) {
            setAuthStep((prev) => (prev === "app" ? "login" : prev));
          }
          return;
        }

        setIsAuthenticated(true);
        setIsDemoMode(false);
        if (!pendingRegistration) {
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

        if (metadataRole) {
          setRole(metadataRole);
        }

        if (!useSupabaseRemoteData) {
          setRemoteUser(null);
          setSessionStubUser(null);
          setHasSessionWithoutProfile(false);
          return;
        }

        const stubRole: UserRole = metadataRole ?? "user";
        setSessionStubUser(buildStubFromSession(session.user, stubRole));

        const profile = await fetchSessionProfile();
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
            setRemoteUser(null);
            setSessionStubUser(null);
            setHasSessionWithoutProfile(false);
            setIsAuthenticated(false);
            setRole("user");
            setAuthStep("login");
            toast.error("Your account is suspended. Contact support.");
            return;
          }
          setRemoteUser(profile);
          setRole(profile.role);
          setHasSessionWithoutProfile(false);
          setSessionStubUser(null);
        } else {
          setRemoteUser(null);
          setHasSessionWithoutProfile(true);
          setSessionStubUser(null);
        }
      } finally {
        if (isActive) {
          setAuthSessionResolved(true);
        }
      }
    };

    void sb.auth.getSession().then(({ data }) => {
      void syncSessionState(data.session);
    });

    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((_event, session) => {
      void syncSessionState(session);
    });

    return () => {
      isActive = false;
      subscription.unsubscribe();
    };
  }, [isDemoMode, pendingRegistration]);

  const REMOTE_FETCH_MS = 45_000;

  // Fetch remote app data only when signed in (avoids hung/empty state on auth screens; demo uses local UX).
  useEffect(() => {
    if (!useSupabaseRemoteData) return;
    if (!isAuthenticated || isDemoMode) {
      setIsDataLoading(false);
      setDataLoadError(null);
      return;
    }
    let active = true;
    const scope = remoteUser?.role ?? role;

    setDataLoadError(null);
    setIsDataLoading(true);

    // Admin-only RPCs (admin_audit_logs, admin_daily_stats) are gated below
    // so non-admin sessions don't fire the call and get a noisy 400.
    const isAdminScope = scope === "admin";

    const batch = Promise.all([
      listTasksRemote().then((r) => { if (active && r !== null) setTasks(r); }),
      fetchNotificationsRemote().then((r) => { if (active && r !== null) setNotifications(r as AppNotification[]); }),
      fetchScopedTransactionsRemote(scope).then((r) => { if (active && r !== null) setTransactions(r); }),
      fetchReferralsRemote().then((r) => { if (active && r !== null) setReferrals(r); }),
      fetchAnnouncementsRemote().then((r) => { if (active && r !== null) setAnnouncements(r); }),
      fetchLeaderboardRemote().then((r) => { if (active && r !== null) setLeaderboard(r); }),
      fetchProfilesRemote(scope).then((r) => { if (active && r !== null) setProfiles(r); }),
      fetchSubmissionsRemote(scope, remoteUser?.id ?? sessionStubUser?.id).then((r) => { if (active && r !== null) setSubmissions(r); }),
      isAdminScope
        ? fetchAuditLogsRemote().then((r) => { if (active && r !== null) setAuditLogs(r); })
        : Promise.resolve(),
      isAdminScope
        ? fetchAdminDailyStatsRemote(30).then((r) => { if (active && r !== null) setDailyStats(r); })
        : Promise.resolve(),
      fetchUserStreakRemote().then((r) => { if (active && r !== null) setUserStreak(r); }),
    ]);

    Promise.race([
      batch,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(`Loading timed out after ${REMOTE_FETCH_MS / 1000}s. Check network and Supabase.`)), REMOTE_FETCH_MS);
      }),
    ])
      .catch((err: unknown) => {
        if (active) {
          setDataLoadError(err instanceof Error ? err.message : "Could not load data");
        }
      })
      .finally(() => {
        if (active) setIsDataLoading(false);
      });

    return () => { active = false; };
  }, [remoteUser, sessionStubUser, role, isAuthenticated, isDemoMode]);

  /** Trigger a full data refresh from Supabase (call after any mutation). */
  const refreshData = () => {
    const u = remoteUser ?? sessionStubUser;
    if (!useSupabaseRemoteData || !u) return;
    const scope = u.role;
    setIsDataLoading(true);
    Promise.all([
      listTasksRemote().then((r) => { if (r !== null) setTasks(r); }),
      fetchNotificationsRemote().then((r) => { if (r !== null) setNotifications(r as AppNotification[]); }),
      fetchScopedTransactionsRemote(scope).then((r) => { if (r !== null) setTransactions(r); }),
      fetchReferralsRemote().then((r) => { if (r !== null) setReferrals(r); }),
      fetchAnnouncementsRemote().then((r) => { if (r !== null) setAnnouncements(r); }),
      fetchLeaderboardRemote().then((r) => { if (r !== null) setLeaderboard(r); }),
      fetchProfilesRemote(scope).then((r) => { if (r !== null) setProfiles(r); }),
      fetchSubmissionsRemote(scope, u.id).then((r) => { if (r !== null) setSubmissions(r); }),
      fetchAuditLogsRemote().then((r) => { if (r !== null) setAuditLogs(r); }),
      fetchAdminDailyStatsRemote(30).then((r) => { if (r !== null) setDailyStats(r); }),
      fetchUserStreakRemote().then((r) => { if (r !== null) setUserStreak(r); }),
    ]).finally(() => setIsDataLoading(false));
  };

  const user = remoteUser ?? sessionStubUser ?? buildFallbackUser(role);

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

  const unreadCount = notifications.filter((n) => !n.read).length;

  const toggleCurrency = () => {
    setCurrency((prev) => (prev === "USD" ? "BDT" : "USD"));
  };

  const switchRole = (newRole: UserRole) => {
    if (!demoToolsEnabled && !isDemoMode) {
      return;
    }
    setRole(newRole);
    setActiveTab("home");
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (useSupabaseRemoteData) {
      void markNotificationReadRemote(id).catch(() => {
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: false } : n)));
      });
    }
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (useSupabaseRemoteData) {
      void markAllNotificationsReadRemote().catch(() => {
        void refreshNotifications();
      });
    }
  };

  const deleteNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (useSupabaseRemoteData) {
      void deleteNotificationRemote(id).catch(() => {
        void refreshNotifications();
      });
    }
  };

  const clearAllNotifications = () => {
    setNotifications([]);
    if (useSupabaseRemoteData) {
      void clearAllNotificationsRemote().catch(() => {
        void refreshNotifications();
      });
    }
  };

  const beginRegistration = (registration: PendingRegistrationDraft) => {
    setPendingRole(null);
    setPendingRegistration(registration);
  };

  const completeOnboarding = async (kyc?: KYCSubmissionDraft) => {
    if (!pendingRegistration) {
      throw new Error("Registration details are missing. Please start registration again.");
    }

    if (!pendingRole) {
      throw new Error("Please choose a role before completing onboarding.");
    }

    const requestedRole = pendingRole;
    const accountRole: "user" | "agent" = requestedRole === "agent" ? "user" : requestedRole;

    const onboardingResult = await completeSupabaseOnboarding({
      registration: pendingRegistration,
      role: accountRole,
      kyc,
    });

    if (requestedRole === "agent") {
      try {
        await submitAgentUpgradeRemote({
          business_name: `${kyc?.fullName || pendingRegistration.fullName}'s agent request`,
          contact_number: kyc?.phone || "Not provided",
          email: pendingRegistration.email,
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
    setPendingRegistration(null);
    setPendingRole(null);
    localStorage.removeItem("pending_referral_code");
    setIsDemoMode(false);
    setIsAuthenticated(true);
    setSelectedTaskId(null);
    setActiveTab("home");
    setAuthStep("app");
  };

  const handleRegister = (selectedRole: "user" | "agent") => {
    setPendingRole(selectedRole);
    setAuthStep("kyc");
  };

  const handleSkipAuth = () => {
    if (!demoToolsEnabled || isAdminSubdomain()) {
      return;
    }
    if (pendingRole) {
      setRole(pendingRole);
    }
    setPendingRegistration(null);
    setHasSessionWithoutProfile(false);
    setRemoteUser(null);
    setSessionStubUser(null);
    setIsDemoMode(true);
    setIsAuthenticated(true);
    setSelectedTaskId(null);
    setActiveTab("home");
    setAuthStep("app");
  };

  const handleLogout = async () => {
    if (isNativeApp()) {
      try {
        await deleteMyPushTokensRemote();
      } catch {
        // best-effort: still sign out
      }
    }
    try {
      await getSupabaseBrowserClient().auth.signOut();
    } catch (error) {
      console.error("Failed to sign out cleanly:", error);
    } finally {
      setRemoteUser(null);
      setSessionStubUser(null);
      setHasSessionWithoutProfile(false);
      setRole("user");
      setPendingRegistration(null);
      setPendingRole(null);
      setIsDemoMode(false);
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
  };

  return (
    <AppContext.Provider
      value={{
        user,
        role,
        currency,
        toggleCurrency,
        switchRole,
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
        completeOnboarding,
        handleRegister,
        handleSkipAuth,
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
        isDemoMode,
        hasSessionWithoutProfile,
        remoteDataEnabled: useSupabaseRemoteData,
        dataLoadError,
        clearDataLoadError,
      }}
    >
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
