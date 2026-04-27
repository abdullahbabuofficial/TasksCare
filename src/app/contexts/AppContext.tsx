import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { Currency } from "../components/CurrencyToggle";
import { UserRole } from "../components/BottomNav";
import { currentUser, currentAgent, currentAdmin, User, mockTasks } from "../lib/mockData";
import type { Task } from "../lib/mockData";
import { fetchSessionProfile, listTasksRemote, fetchNotificationsRemote, useSupabaseRemoteData } from "@/lib/api/remoteData";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import { demoToolsEnabled } from "@/lib/appConfig";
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

const initialNotifications: AppNotification[] = [
  {
    id: "n1", type: "task",
    title: "New Task Available",
    message: "Install CashFlow App — Earn $0.50. 45 slots remaining.",
    time: "2026-04-26 10:30 AM", timeAgo: "5 min ago", read: false, date: "2026-04-26",
    actionLabel: "View Task", actionTab: "tasks",
  },
  {
    id: "n2", type: "earning",
    title: "Payment Approved! 🎉",
    message: "Your earnings of $2.00 from 'Write Product Review' have been approved.",
    time: "2026-04-26 09:15 AM", timeAgo: "1 hour ago", read: false, date: "2026-04-26",
    amount: 2.00, actionLabel: "View Earnings", actionTab: "earnings",
  },
  {
    id: "n3", type: "referral",
    title: "New Referral Joined!",
    message: "Sifat Hossain joined EarnTask Pro using your referral link. You earned L1 commission!",
    time: "2026-04-26 08:00 AM", timeAgo: "2 hours ago", read: false, date: "2026-04-26",
    amount: 0.15, actionLabel: "View Referrals", actionTab: "referral",
  },
  {
    id: "n4", type: "withdrawal",
    title: "Withdrawal Processing",
    message: "Your withdrawal request of $10.00 via bKash is being processed. Expected: 24hrs.",
    time: "2026-04-24 11:30 AM", timeAgo: "2 days ago", read: false, date: "2026-04-24",
    amount: 10.00,
  },
  {
    id: "n5", type: "announcement",
    title: "⚡ Double Commission Weekend!",
    message: "Earn 2x referral commissions this weekend (Apr 27-28). 40% on L1, 10% on L2!",
    time: "2026-04-24 09:00 AM", timeAgo: "2 days ago", read: true, date: "2026-04-24",
    actionLabel: "Share Your Link", actionTab: "referral",
  },
  {
    id: "n6", type: "earning",
    title: "Commission Earned!",
    message: "You earned $0.06 L2 commission from Tanvir Islam's task earnings.",
    time: "2026-04-22 08:30 AM", timeAgo: "4 days ago", read: true, date: "2026-04-22",
    amount: 0.06,
  },
  {
    id: "n7", type: "task",
    title: "Task Submitted for Review",
    message: "Your YouTube Subscribe task has been submitted. Agent will review within 24 hours.",
    time: "2026-04-25 04:20 PM", timeAgo: "Yesterday", read: true, date: "2026-04-25",
  },
  {
    id: "n8", type: "system",
    title: "⚠️ Maintenance Scheduled",
    message: "Platform maintenance on May 1 from 2AM–4AM BDT. No interruption to earnings.",
    time: "2026-04-23 12:00 PM", timeAgo: "3 days ago", read: true, date: "2026-04-23",
  },
  {
    id: "n9", type: "promotion",
    title: "🎯 You Reached Level 5!",
    message: "Congratulations! You've reached Level 5. Unlock bonus tasks and higher rewards!",
    time: "2026-04-21 03:00 PM", timeAgo: "5 days ago", read: true, date: "2026-04-21",
    actionLabel: "View Profile", actionTab: "profile",
  },
  {
    id: "n10", type: "earning",
    title: "Financial Survey Approved",
    message: "Your $1.50 earning from 'Complete Financial Survey' has been approved and credited.",
    time: "2026-04-21 02:15 PM", timeAgo: "5 days ago", read: true, date: "2026-04-21",
    amount: 1.50,
  },
];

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
  const [tasks, setTasks] = useState<Task[]>(mockTasks);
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

  // Fetch tasks and notifications from Supabase when remote data is enabled
  useEffect(() => {
    if (!useSupabaseRemoteData) return;
    let active = true;

    void listTasksRemote().then((result) => {
      if (active && result !== null) setTasks(result);
    });

    void fetchNotificationsRemote().then((result) => {
      if (active && result !== null) setNotifications(result as AppNotification[]);
    });

    return () => { active = false; };
  }, [remoteUser]);

  const user =
    remoteUser ?? (role === "admin" ? currentAdmin : role === "agent" ? currentAgent : currentUser);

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
      setTasks(mockTasks);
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
