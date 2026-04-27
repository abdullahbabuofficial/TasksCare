import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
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
import type { Announcement, LeaderboardData, ReferralNode, Submission, Task, Transaction, User } from "@/lib/models";
import {
  completeSupabaseOnboarding,
  type KYCSubmissionDraft,
  type PendingRegistrationDraft,
} from "@/lib/api/auth";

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
  // ✅ FIX #36: Shared notification state — synced across dropdown + full page
  notifications: AppNotification[];
  unreadCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;
  clearAllNotifications: () => void;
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
    name: role === "admin" ? "Admin" : role === "agent" ? "Agent" : "User",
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
  /** Set when VITE_USE_SUPABASE_DATA=true and a Supabase session + profile load succeeds. */
  const [remoteUser, setRemoteUser] = useState<User | null>(null);

  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    let isActive = true;

    const syncSessionState = async (session: Session | null) => {
      if (!isActive) {
        return;
      }

      if (!session?.user) {
        setRemoteUser(null);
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
      if (metadataRole) {
        setRole(metadataRole);
      }

      if (!useSupabaseRemoteData) {
        setRemoteUser(null);
        return;
      }

      const profile = await fetchSessionProfile();
      if (!isActive) {
        return;
      }
      if (profile) {
        setRemoteUser(profile);
        setRole(profile.role);
      } else {
        setRemoteUser(null);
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

  // Fetch remote app data from Supabase when remote data is enabled
  useEffect(() => {
    if (!useSupabaseRemoteData) return;
    let active = true;

    void listTasksRemote().then((result) => {
      if (active && result !== null) setTasks(result);
    });

    void fetchNotificationsRemote().then((result) => {
      if (active && result !== null) setNotifications(result as AppNotification[]);
    });

    const scope = remoteUser?.role ?? role;

    void fetchScopedTransactionsRemote(scope).then((result) => {
      if (active && result !== null) {
        setTransactions(result);
      }
    });

    void fetchReferralsRemote().then((result) => {
      if (active && result !== null) {
        setReferrals(result);
      }
    });

    void fetchAnnouncementsRemote().then((result) => {
      if (active && result !== null) {
        setAnnouncements(result);
      }
    });

    void fetchLeaderboardRemote().then((result) => {
      if (active && result !== null) {
        setLeaderboard(result);
      }
    });

    void fetchProfilesRemote(scope).then((result) => {
      if (active && result !== null) {
        setProfiles(result);
      }
    });

    void fetchSubmissionsRemote(scope).then((result) => {
      if (active && result !== null) {
        setSubmissions(result);
      }
    });

    void fetchAuditLogsRemote().then((result) => {
      if (active && result !== null) {
        setAuditLogs(result);
      }
    });

    void fetchAdminDailyStatsRemote(30).then((result) => {
      if (active && result !== null) {
        setDailyStats(result);
      }
    });

    void fetchUserStreakRemote().then((result) => {
      if (active && result !== null) {
        setUserStreak(result);
      }
    });

    return () => { active = false; };
  }, [remoteUser, role]);

  const user = remoteUser ?? buildFallbackUser(role);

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
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const deleteNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const clearAllNotifications = () => {
    setNotifications([]);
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

    await completeSupabaseOnboarding({
      registration: pendingRegistration,
      role: pendingRole,
      kyc,
    });

    if (pendingRole) {
      setRole(pendingRole);
    }
    setPendingRegistration(null);
    setPendingRole(null);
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
    if (!demoToolsEnabled) {
      return;
    }
    if (pendingRole) {
      setRole(pendingRole);
    }
    setPendingRegistration(null);
    setIsDemoMode(true);
    setIsAuthenticated(true);
    setSelectedTaskId(null);
    setActiveTab("home");
    setAuthStep("app");
  };

  const handleLogout = async () => {
    try {
      await getSupabaseBrowserClient().auth.signOut();
    } catch (error) {
      console.error("Failed to sign out cleanly:", error);
    } finally {
      setRemoteUser(null);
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
        authStep,
        setAuthStep,
        isAuthenticated,
        beginRegistration,
        completeOnboarding,
        handleRegister,
        handleSkipAuth,
        handleLogout,
        pendingRole,
        notifications,
        unreadCount,
        markNotificationRead,
        markAllNotificationsRead,
        deleteNotification,
        clearAllNotifications,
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
