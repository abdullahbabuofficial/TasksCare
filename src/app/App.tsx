import { useCallback, useState, useEffect, useRef, lazy, Suspense } from "react";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AppLoadingScreen } from "./components/AppLoadingScreen";
import { AppProvider, useApp, type AuthStep } from "./contexts/AppContext";
import { ThemeProvider, useTheme } from "next-themes";
import { Toaster } from "./components/ui/sonner";
import { isAdminSubdomain, publicSiteOrigin } from "@/lib/siteUrl";
import { useSpaRoute } from "@/lib/useSpaRoute";
import { TopBar } from "./components/TopBar";
import { BottomNav } from "./components/BottomNav";
import { DesktopSidebar } from "./components/DesktopSidebar";
import { MobileSidebar } from "./components/MobileSidebar";
import { AnnouncementBanner } from "./components/AnnouncementBanner";
import { Button } from "./components/ui/button";
import { Moon, Sun, RefreshCw } from "lucide-react";

// Auth Pages
import { Splash } from "./pages/auth/Splash";
import { Login } from "./pages/auth/Login";
import { Register } from "./pages/auth/Register";
import { OTPVerification } from "./pages/auth/OTPVerification";
import { RoleSelection } from "./pages/auth/RoleSelection";
import { KYCForm } from "./pages/auth/KYCForm";
import { ForgotPassword } from "./pages/auth/ForgotPassword";
import { PasswordResetVerify } from "./pages/auth/PasswordResetVerify";

import { UserRole } from "./components/BottomNav";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./components/ui/tabs";
import { demoToolsEnabled } from "@/lib/appConfig";
import { isNativeApp } from "@/lib/nativePlatform";
import { initWorkerPushNotifications } from "@/lib/pushNotifications";
import { toast } from "sonner";

const AuditTrackerPanel = demoToolsEnabled
  ? lazy(() => import("./components/AuditTracker").then((m) => ({ default: m.AuditTracker })))
  : null;

const SupabaseTODODashboardPage = demoToolsEnabled
  ? lazy(() => import("./components/SupabaseTODODashboard").then((m) => ({ default: m.SupabaseTODODashboard })))
  : null;

const SupportLauncher = lazy(() =>
  import("./components/SupportLauncher").then((m) => ({ default: m.SupportLauncher })),
);

// App pages are only needed after auth and tab selection, so keep them out of the initial bundle.
const UserHome = lazy(() => import("./pages/user/UserHome").then((m) => ({ default: m.UserHome })));
const UserTasks = lazy(() => import("./pages/user/UserTasks").then((m) => ({ default: m.UserTasks })));
const TaskDetails = lazy(() => import("./pages/user/TaskDetails").then((m) => ({ default: m.TaskDetails })));
const UserEarnings = lazy(() => import("./pages/user/UserEarnings").then((m) => ({ default: m.UserEarnings })));
const UserWallet = lazy(() => import("./pages/user/UserWallet").then((m) => ({ default: m.UserWallet })));
const UserWithdraw = lazy(() => import("./pages/user/UserWithdraw").then((m) => ({ default: m.UserWithdraw })));
const UserReferral = lazy(() => import("./pages/user/UserReferral").then((m) => ({ default: m.UserReferral })));
const UserProfile = lazy(() => import("./pages/user/UserProfile").then((m) => ({ default: m.UserProfile })));
const UserNotifications = lazy(() => import("./pages/user/UserNotifications").then((m) => ({ default: m.UserNotifications })));
const AgentUpgrade = lazy(() => import("./pages/user/AgentUpgrade").then((m) => ({ default: m.AgentUpgrade })));
const UserLeaderboard = lazy(() => import("./pages/user/UserLeaderboard").then((m) => ({ default: m.UserLeaderboard })));
const UserHelp = lazy(() => import("./pages/user/UserHelp").then((m) => ({ default: m.UserHelp })));
const UserActivity = lazy(() => import("./pages/user/UserActivity").then((m) => ({ default: m.UserActivity })));
const UserSettings = lazy(() => import("./pages/user/UserSettings").then((m) => ({ default: m.UserSettings })));

const AgentHome = lazy(() => import("./pages/agent/AgentHome").then((m) => ({ default: m.AgentHome })));
const AgentDeposit = lazy(() => import("./pages/agent/AgentDeposit").then((m) => ({ default: m.AgentDeposit })));
const CreateTask = lazy(() => import("./pages/agent/CreateTask").then((m) => ({ default: m.CreateTask })));
const AgentReviews = lazy(() => import("./pages/agent/AgentReviews").then((m) => ({ default: m.AgentReviews })));
const AgentTaskList = lazy(() => import("./pages/agent/AgentTaskList").then((m) => ({ default: m.AgentTaskList })));
const AgentWallet = lazy(() => import("./pages/agent/AgentWallet").then((m) => ({ default: m.AgentWallet })));
const AgentReports = lazy(() => import("./pages/agent/AgentReports").then((m) => ({ default: m.AgentReports })));
const AgentSettings = lazy(() => import("./pages/agent/AgentSettings").then((m) => ({ default: m.AgentSettings })));

const AdminHome = lazy(() => import("./pages/admin/AdminHome").then((m) => ({ default: m.AdminHome })));
const AdminUsers = lazy(() => import("./pages/admin/AdminUsers").then((m) => ({ default: m.AdminUsers })));
const AdminAgents = lazy(() => import("./pages/admin/AdminAgents").then((m) => ({ default: m.AdminAgents })));
const AdminTasks = lazy(() => import("./pages/admin/AdminTasks").then((m) => ({ default: m.AdminTasks })));
const AdminSubmissions = lazy(() => import("./pages/admin/AdminSubmissions").then((m) => ({ default: m.AdminSubmissions })));
const AdminDeposits = lazy(() => import("./pages/admin/AdminDeposits").then((m) => ({ default: m.AdminDeposits })));
const AdminWithdrawals = lazy(() => import("./pages/admin/AdminWithdrawals").then((m) => ({ default: m.AdminWithdrawals })));
const AdminTransactions = lazy(() => import("./pages/admin/AdminTransactions").then((m) => ({ default: m.AdminTransactions })));
const AdminReferrals = lazy(() => import("./pages/admin/AdminReferrals").then((m) => ({ default: m.AdminReferrals })));
const AdminCurrency = lazy(() => import("./pages/admin/AdminCurrency").then((m) => ({ default: m.AdminCurrency })));
const AdminRoleAccess = lazy(() => import("./pages/admin/AdminRoleAccess").then((m) => ({ default: m.AdminRoleAccess })));
const AdminFraud = lazy(() => import("./pages/admin/AdminFraud").then((m) => ({ default: m.AdminFraud })));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings").then((m) => ({ default: m.AdminSettings })));
const AdminAnnouncements = lazy(() => import("./pages/admin/AdminAnnouncements").then((m) => ({ default: m.AdminAnnouncements })));
const AdminWalletAdjust = lazy(() => import("./pages/admin/AdminWalletAdjust").then((m) => ({ default: m.AdminWalletAdjust })));
const AdminKYCReview = lazy(() => import("./pages/admin/AdminKYCReview").then((m) => ({ default: m.AdminKYCReview })));
const AdminBroadcast = lazy(() => import("./pages/admin/AdminBroadcast").then((m) => ({ default: m.AdminBroadcast })));
const AdminReports = lazy(() => import("./pages/admin/AdminReports").then((m) => ({ default: m.AdminReports })));
const AdminSystemLogs = lazy(() => import("./pages/admin/AdminSystemLogs").then((m) => ({ default: m.AdminSystemLogs })));
const AdminBlogPosts = lazy(() => import("./pages/admin/AdminBlogPosts").then((m) => ({ default: m.AdminBlogPosts })));
const AdminEvents = lazy(() => import("./pages/admin/AdminEvents").then((m) => ({ default: m.AdminEvents })));
const AdminSupport = lazy(() => import("./pages/admin/AdminSupport").then((m) => ({ default: m.AdminSupport })));
const AdminMailbox = lazy(() => import("./pages/admin/AdminMailbox").then((m) => ({ default: m.AdminMailbox })));
const UserBlog = lazy(() => import("./pages/user/UserBlog").then((m) => ({ default: m.UserBlog })));
const UserEvents = lazy(() => import("./pages/user/UserEvents").then((m) => ({ default: m.UserEvents })));
const PublicSite = lazy(() => import("./pages/public/PublicSite").then((m) => ({ default: m.PublicSite })));

function normalizePathname(pathname: string): string {
  if (!pathname) return "/";
  const normalized = pathname.replace(/\/+$/, "");
  return normalized.length > 0 ? normalized : "/";
}

// Capture referral codes from /ref/<code> links and redirect to /sign-up
function captureReferralFromUrl(): void {
  const match = window.location.pathname.match(/^\/ref\/([^/?#]+)$/i);
  if (!match) return;

  let code = decodeURIComponent(match[1]).trim();
  const uuidRe =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (uuidRe.test(code)) {
    code = code.toLowerCase();
  } else {
    code = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  if (code.length < 6 && !uuidRe.test(code)) return;

  localStorage.setItem("pending_referral_code", code);
  window.history.replaceState({}, "", `/sign-up?ref=${encodeURIComponent(code)}`);
}
captureReferralFromUrl();

function authPathForStep(step: string): string {
  switch (step) {
    case "splash":
      return "/";
    case "login":
      return "/sign-in";
    case "register":
      return "/sign-up";
    case "otp":
      return "/verify";
    case "role-select":
      return "/choose-role";
    case "kyc":
      return "/onboarding";
    default:
      return "/sign-in";
  }
}

function authStepFromPath(pathname: string, adminHost: boolean): string | null {
  const path = normalizePathname(pathname);
  if (path === "/" || path === "/auth") {
    return adminHost ? "login" : "splash";
  }
  switch (path) {
    case "/auth/splash":
      return adminHost ? "login" : "splash";
    case "/sign-in":
    case "/auth/login":
      return "login";
    case "/sign-up":
    case "/auth/register":
      return adminHost ? "login" : "register";
    case "/forgot-password":
      return adminHost ? "login" : "login";
    case "/verify":
    case "/auth/otp":
      return adminHost ? "login" : "otp";
    case "/choose-role":
    case "/auth/role-select":
      return adminHost ? "login" : "role-select";
    case "/onboarding":
    case "/auth/kyc":
      return adminHost ? "login" : "kyc";
    default:
      return null;
  }
}

function isAuthRoutePath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  return (
    path === "/sign-in" ||
    path === "/sign-up" ||
    path === "/forgot-password" ||
    path === "/verify" ||
    path === "/choose-role" ||
    path === "/onboarding" ||
    path.startsWith("/auth/")
  );
}

function appPathFor(role: UserRole, tab: string): string {
  const adminPaths: Record<string, string> = {
    home: "/",
    users: "/users",
    agents: "/agents",
    tasks: "/tasks",
    "create-task": "/tasks/new",
    submissions: "/submissions",
    deposits: "/deposits",
    withdrawals: "/withdrawals",
    transactions: "/transactions",
    referrals: "/referrals",
    fraud: "/fraud",
    currency: "/currency",
    settings: "/settings",
    "role-access": "/permissions",
    money: "/finance",
    announcements: "/announcements",
    "wallet-adjust": "/wallet-adjust",
    "kyc-review": "/kyc-review",
    broadcast: "/broadcast",
    reports: "/reports",
    "system-logs": "/system-logs",
    "supabase-todo": "/checklist",
    post: "/post",
    events: "/events",
    support: "/support",
    mailbox: "/mailbox",
  };
  const appPaths: Record<string, string> = {
    home: "/home",
    tasks: "/tasks",
    "task-details": "/tasks/view",
    earnings: "/earnings",
    wallet: "/wallet",
    withdraw: "/withdraw",
    referral: "/referrals",
    profile: "/profile",
    notifications: "/notifications",
    "agent-upgrade": "/upgrade",
    leaderboard: "/leaderboard",
    help: "/help",
    activity: "/activity",
    deposit: "/deposit",
    "create-task": "/tasks/new",
    reviews: "/reviews",
    reports: "/reports",
    settings: "/settings",
    blogs: "/blogs",
    events: "/events",
  };
  if (role === "admin") return adminPaths[tab] ?? "/";
  return appPaths[tab] ?? "/home";
}

function tabFromAppPath(pathname: string, role: UserRole): { tab: string | null; invalid: boolean } {
  const path = normalizePathname(pathname);
  if (path === "/" && role === "admin") {
    return { tab: "home", invalid: false };
  }
  if (path === "/" && role !== "admin") {
    return { tab: "home", invalid: false };
  }
  const parts = path.split("/").filter(Boolean);

  if (parts[0] === "app") {
    if (parts.length < 2) {
      return { tab: "home", invalid: false };
    }

    const roleSegment = parts[1];
    const tabSegment = parts[2] ?? "home";
    if (roleSegment !== role) {
      return { tab: "home", invalid: false };
    }
    return { tab: tabSegment === "task" ? "tasks" : tabSegment, invalid: false };
  }

  const adminAliases: Record<string, string> = {
    dashboard: "home",
    users: "users",
    user: "users",
    agents: "agents",
    agent: "agents",
    tasks: "tasks",
    task: "tasks",
    "tasks-new": "create-task",
    submissions: "submissions",
    submission: "submissions",
    deposits: "deposits",
    withdrawals: "withdrawals",
    transactions: "transactions",
    referrals: "referrals",
    referral: "referrals",
    fraud: "fraud",
    currency: "currency",
    settings: "settings",
    permissions: "role-access",
    access: "role-access",
    finance: "money",
    announcements: "announcements",
    announcement: "announcements",
    "wallet-adjust": "wallet-adjust",
    wallets: "wallet-adjust",
    "kyc-review": "kyc-review",
    kyc: "kyc-review",
    broadcast: "broadcast",
    reports: "reports",
    logs: "system-logs",
    "system-logs": "system-logs",
    checklist: "supabase-todo",
    post: "post",
    posts: "post",
    blog: "post",
    events: "events",
    event: "events",
    support: "support",
    desk: "support",
    mailbox: "mailbox",
    inbox: "mailbox",
  };
  const userAliases: Record<string, string> = {
    home: "home",
    tasks: "tasks",
    task: "tasks",
    earnings: "earnings",
    wallet: "wallet",
    withdraw: "withdraw",
    referrals: "referral",
    referral: "referral",
    profile: "profile",
    notifications: "notifications",
    upgrade: "agent-upgrade",
    leaderboard: "leaderboard",
    help: "help",
    activity: "activity",
    blogs: "blogs",
    blog: "blogs",
    settings: "settings",
    events: "events",
    event: "events",
  };
  const agentAliases: Record<string, string> = {
    home: "home",
    dashboard: "home",
    tasks: "tasks",
    task: "tasks",
    deposit: "deposit",
    "tasks-new": "create-task",
    reviews: "reviews",
    wallet: "wallet",
    reports: "reports",
    settings: "settings",
    profile: "profile",
    blogs: "blogs",
    blog: "blogs",
  };

  const slug = parts.join("-");
  const aliases = role === "admin" ? adminAliases : role === "agent" ? agentAliases : userAliases;
  const tab = aliases[slug] ?? aliases[parts[0]];
  if (tab) {
    return { tab, invalid: false };
  }

  return { tab: null, invalid: true };
}

// ─── Auth Flow ────────────────────────────────────────────────────────────────

function AuthFlow() {
  const {
    authStep,
    setAuthStep,
    beginRegistration,
    completeOnboarding,
    handleRegister,
    handleSkipAuth,
    pendingRegistration,
  } = useApp();
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showPasswordResetVerify, setShowPasswordResetVerify] = useState(false);
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState("");
  const [registeredEmail, setRegisteredEmail] = useState<string>("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [authRouteNotFound, setAuthRouteNotFound] = useState(false);
  const adminHost = isAdminSubdomain();

  const navigateAuthStep = useCallback((step: Exclude<AuthStep, "app">) => {
    const target = authPathForStep(step);
    const current = normalizePathname(window.location.pathname);
    if (current !== target) {
      window.history.replaceState({}, "", target);
    }
    setAuthStep(step);
  }, [setAuthStep]);
  const hasRegistrationDraft = Boolean(registeredEmail || pendingRegistration?.email);

  useEffect(() => {
    const stepFromPath = authStepFromPath(window.location.pathname, adminHost);
    const path = normalizePathname(window.location.pathname);

    if (!adminHost && path === "/forgot-password") {
      setAuthRouteNotFound(false);
      setShowPasswordResetVerify(false);
      setShowForgotPassword(true);
      if (authStep !== "login") {
        setAuthStep("login");
      }
      return;
    }

    if (path.startsWith("/auth/") && !stepFromPath) {
      setAuthRouteNotFound(true);
      return;
    }

    setAuthRouteNotFound(false);
    if (
      stepFromPath &&
      stepFromPath !== authStep &&
      !(stepFromPath === "splash" && (path === "/" || path === "/auth") && authStep !== "splash")
    ) {
      setAuthStep(stepFromPath as typeof authStep);
    }
  }, [adminHost, authStep, setAuthStep]);

  useEffect(() => {
    if ((authStep === "role-select" || authStep === "kyc") && !emailVerified) {
      if (hasRegistrationDraft) {
        navigateAuthStep("otp");
      } else {
        navigateAuthStep("register");
      }
    }
  }, [authStep, emailVerified, hasRegistrationDraft, navigateAuthStep]);

  // Fix P1-7: Move setState out of render body to avoid state update during render
  useEffect(() => {
    if (adminHost && authStep === "splash") {
      setAuthStep("login");
    }
    if (adminHost && (showForgotPassword || showPasswordResetVerify)) {
      setShowForgotPassword(false);
      setShowPasswordResetVerify(false);
      setAuthStep("login");
      return;
    }
    if (adminHost && authStep !== "login" && authStep !== "app") {
      setShowForgotPassword(false);
      setShowPasswordResetVerify(false);
      if (authStep !== "splash") {
        setAuthStep("login");
      }
    }
  }, [adminHost, authStep, setAuthStep, showForgotPassword, showPasswordResetVerify]);

  useEffect(() => {
    if (authStep === "app") {
      return;
    }
    if (showForgotPassword) {
      const current = normalizePathname(window.location.pathname);
      if (current !== "/forgot-password") {
        window.history.replaceState({}, "", "/forgot-password");
      }
      return;
    }
    const target = authPathForStep(authStep);
    const current = normalizePathname(window.location.pathname);
    const isAdminDeepLink =
      adminHost &&
      authStep === "login" &&
      current !== "/" &&
      current !== "/sign-in" &&
      !current.startsWith("/auth");
    if (isAdminDeepLink) {
      return;
    }
    if (current !== target) {
      window.history.replaceState({}, "", target);
    }
  }, [adminHost, authStep, showForgotPassword]);

  if (authRouteNotFound) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm">
          <h2 className="text-xl font-semibold">Page not found</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            This auth route does not exist.
          </p>
          <Button className="mt-4" onClick={() => navigateAuthStep("login")}>
            Go to Sign In
          </Button>
        </div>
      </div>
    );
  }

  if (adminHost && (showForgotPassword || showPasswordResetVerify)) {
    return <AppLoadingScreen message="Loading…" />;
  }

  if (showPasswordResetVerify) {
    return (
      <PasswordResetVerify
        email={forgotPasswordEmail}
        onBack={() => {
          setShowPasswordResetVerify(false);
          setShowForgotPassword(true);
        }}
        onComplete={() => {
          setShowPasswordResetVerify(false);
          navigateAuthStep("login");
          toast.success("Password updated successfully. Please sign in with your new password.", {
            duration: 5000,
          });
        }}
      />
    );
  }

  if (showForgotPassword) {
    return (
      <ForgotPassword
        onBack={() => {
          setShowForgotPassword(false);
          navigateAuthStep("login");
        }}
        onSent={(email) => {
          setForgotPasswordEmail(email);
          setShowForgotPassword(false);
          setShowPasswordResetVerify(true);
        }}
      />
    );
  }

  // On admin subdomain, skip splash and go straight to login (guard while effect fires)
  if (adminHost && authStep === "splash") {
    return <AppLoadingScreen message="Opening admin sign-in…" />;
  }

  if (adminHost && authStep !== "login" && authStep !== "app") {
    return <AppLoadingScreen message="Redirecting…" />;
  }

  switch (authStep) {
    case "splash":
      return (
        <div className="relative">
          <Splash onComplete={() => navigateAuthStep("login")} />
          {demoToolsEnabled && (
            <button
              onClick={handleSkipAuth}
              className="absolute bottom-8 left-1/2 -translate-x-1/2 rounded-full border border-white/30 bg-white/10 px-6 py-2 text-sm text-white backdrop-blur hover:bg-white/20 transition-colors"
            >
              Skip to Demo →
            </button>
          )}
        </div>
      );

    case "login":
      return (
        <Login
          onLogin={() => setAuthStep("app")}
          onNavigateToRegister={() => {
            if (!adminHost) navigateAuthStep("register");
          }}
          onNavigateToForgotPassword={() => {
            if (!adminHost) {
              window.history.replaceState({}, "", "/forgot-password");
              setShowForgotPassword(true);
            }
          }}
          hideRegister={adminHost}
          hideForgotPassword={adminHost}
          title={adminHost ? "Admin Sign In" : undefined}
          subtitle={adminHost ? "Authorized administrators only" : undefined}
        />
      );

    case "register":
      return (
        <Register
          onRegister={(registration) => {
            beginRegistration(registration);
            setRegisteredEmail(registration.email);
            setEmailVerified(false);
            navigateAuthStep("otp");
          }}
          onNavigateToLogin={() => navigateAuthStep("login")}
        />
      );

    case "otp":
      return (
        <OTPVerification
          email={registeredEmail || undefined}
          purpose="verification"
          onBack={() => navigateAuthStep("register")}
          onVerified={() => {
            setEmailVerified(true);
            navigateAuthStep("role-select");
          }}
        />
      );

    case "role-select":
      return (
        <RoleSelection
          onSelectRole={(role) => {
            handleRegister(role);
            navigateAuthStep("kyc");
          }}
        />
      );

    case "kyc":
      return (
        <KYCForm
          initialFullName={pendingRegistration?.fullName}
          onComplete={async (data) => {
            try {
              await completeOnboarding(data);
              toast.success("Account created successfully");
            } catch (error) {
              console.error("Failed to complete onboarding:", error);
              const message = error instanceof Error ? error.message : "Failed to complete onboarding";
              toast.error(message);
            }
          }}
        />
      );

    default:
      return <Splash onComplete={() => navigateAuthStep("login")} />;
  }
}

// ─── Main App Content ─────────────────────────────────────────────────────────

function AppContent() {
  const {
    role,
    activeTab,
    setActiveTab,
    currency: _currency,
    toggleCurrency: _toggleCurrency,
    switchRole,
    user,
    authStep,
    handleLogout,
    authSessionResolved,
    isAuthenticated,
    isDemoMode,
    remoteDataEnabled,
    hasSessionWithoutProfile,
    refreshProfile,
    dataLoadError,
    clearDataLoadError,
    setSelectedTaskId,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [appRouteNotFound, setAppRouteNotFound] = useState(false);
  const activeTabRef = useRef(activeTab);
  const skipNextRouteWriteRef = useRef(false);
  const shellGutters = "px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12";

  useSpaRoute(authStep, role, activeTab);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // On admin subdomain, redirect non-admin users back to the main site
  useEffect(() => {
    if (isAdminSubdomain() && authStep === "app" && role !== "admin") {
      window.location.replace(publicSiteOrigin);
    }
  }, [authStep, role]);

  useEffect(() => {
    if (authStep !== "app") {
      setAppRouteNotFound(false);
      return;
    }

    const syncFromUrl = () => {
      const path = normalizePathname(window.location.pathname);

      if (isAuthRoutePath(path)) {
        const target = appPathFor(role, "home");
        const currentTab = activeTabRef.current;
        window.history.replaceState({}, "", target);
        activeTabRef.current = "home";
        setAppRouteNotFound(false);
        if (currentTab !== "home") {
          skipNextRouteWriteRef.current = true;
          setActiveTab("home");
        }
        return;
      }

      const { tab, invalid } = tabFromAppPath(path, role);
      if (invalid || !tab) {
        setAppRouteNotFound(true);
        return;
      }

      setAppRouteNotFound(false);
      if (tab !== activeTabRef.current) {
        skipNextRouteWriteRef.current = true;
        setActiveTab(tab);
      }
    };

    syncFromUrl();
    const onPopState = () => syncFromUrl();
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [authStep, role, setActiveTab]);

  useEffect(() => {
    if (authStep !== "app" || appRouteNotFound) {
      return;
    }
    if (skipNextRouteWriteRef.current) {
      skipNextRouteWriteRef.current = false;
      return;
    }
    const target = appPathFor(role, activeTab);
    const current = normalizePathname(window.location.pathname);
    if (current !== target) {
      window.history.pushState({}, "", target);
    }
  }, [authStep, role, activeTab, appRouteNotFound]);

  const navigateTab = useCallback(
    (tab: string) => {
      const target = appPathFor(role, tab);
      const current = normalizePathname(window.location.pathname);
      activeTabRef.current = tab;
      skipNextRouteWriteRef.current = false;
      setAppRouteNotFound(false);
      if (current !== target) {
        window.history.pushState({}, "", target);
      }
      setActiveTab(tab);
    },
    [role, setActiveTab],
  );

  useEffect(() => {
    const fn = (e: Event) => {
      const d = (e as CustomEvent<{ tab?: string; taskId?: string }>).detail;
      if (d?.tab) navigateTab(d.tab);
      if (d?.taskId) setSelectedTaskId(d.taskId);
    };
    window.addEventListener("taskcare:deeplink", fn);
    return () => window.removeEventListener("taskcare:deeplink", fn);
  }, [navigateTab, setSelectedTaskId]);

  useEffect(() => {
    if (authStep !== "app" || !remoteDataEnabled || isDemoMode || !isAuthenticated) return;
    if (role !== "user" && role !== "agent") return;
    const pushOk =
      (user.notificationPrefs?.push !== false) && (user.notificationPrefs?.tasks !== false);
    void initWorkerPushNotifications({ enabled: pushOk, role });
  }, [
    authStep,
    remoteDataEnabled,
    isDemoMode,
    isAuthenticated,
    role,
    user.notificationPrefs?.push,
    user.notificationPrefs?.tasks,
    user.id,
  ]);

  if (!authSessionResolved) {
    return <AppLoadingScreen message="Checking session…" />;
  }

  // Show auth flow if not authenticated
  if (authStep !== "app") {
    return <AuthFlow />;
  }

  if (
    remoteDataEnabled &&
    isAuthenticated &&
    !isDemoMode &&
    hasSessionWithoutProfile
  ) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
        <h1 className="text-lg font-semibold">Account setup incomplete</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          You&apos;re signed in, but no profile was found in the database. This can happen if onboarding did not finish or row-level security blocked the read. Try again or sign out and contact support.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              void refreshProfile();
            }}
          >
            Retry
          </Button>
          <Button variant="outline" onClick={() => void handleLogout()}>
            Sign out
          </Button>
        </div>
      </div>
    );
  }

  // Prevent flash of non-admin content on admin subdomain while redirecting
  if (isAdminSubdomain() && role !== "admin") {
    return <AppLoadingScreen message="Redirecting to the main site…" />;
  }

  const handleNavigateToProfile = () => navigateTab("profile");
  const handleNavigateToSettings = () => navigateTab("settings");

  const renderUserPage = () => {
    switch (activeTab) {
      case "home": return <UserHome />;
      case "tasks": return <UserTasks />;
      case "task-details": return <TaskDetails onBack={() => navigateTab("tasks")} />;
      case "earnings": return <UserEarnings />;
      case "wallet": return <UserWallet />;
      case "withdraw": return <UserWithdraw />;
      case "referral": return <UserReferral />;
      case "profile": return <UserProfile />;
      case "notifications": return <UserNotifications />;
      case "agent-upgrade": return <AgentUpgrade />;
      case "leaderboard": return <UserLeaderboard />;
      case "help": return <UserHelp />;
      case "activity": return <UserActivity />;
      case "blogs": return <UserBlog />;
      case "events": return <UserEvents />;
      case "settings": return <UserSettings />;
      default: return <UserHome />;
    }
  };

  const renderAgentPage = () => {
    switch (activeTab) {
      case "home": return <AgentHome />;
      case "deposit": return <AgentDeposit />;
      case "tasks": return <AgentTaskList />;
      case "create-task": return <CreateTask />;
      case "reviews": return <AgentReviews />;
      case "wallet": return <AgentWallet />;
      case "reports": return <AgentReports />;
      case "settings": return <AgentSettings />;
      case "profile": return <UserProfile />;
      case "blogs": return <UserBlog />;
      default: return <AgentHome />;
    }
  };

  // Admin money tab = combined deposits+withdrawals
  const AdminMoneyPage = () => (
    <div className="space-y-4">
      <Tabs defaultValue="deposits">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="deposits">Deposits</TabsTrigger>
          <TabsTrigger value="withdrawals">Withdrawals</TabsTrigger>
        </TabsList>
        <TabsContent value="deposits" className="mt-4"><AdminDeposits /></TabsContent>
        <TabsContent value="withdrawals" className="mt-4"><AdminWithdrawals /></TabsContent>
      </Tabs>
    </div>
  );

  const renderAdminPage = () => {
    switch (activeTab) {
      case "home": return <AdminHome />;
      case "users": return <AdminUsers />;
      case "agents": return <AdminAgents />;
      case "tasks": return <AdminTasks />;
      case "submissions": return <AdminSubmissions />;
      case "deposits": return <AdminDeposits />;
      case "withdrawals": return <AdminWithdrawals />;
      case "transactions": return <AdminTransactions />;
      case "referrals": return <AdminReferrals />;
      case "fraud": return <AdminFraud />;
      case "currency": return <AdminCurrency />;
      case "settings": return <AdminSettings />;
      case "role-access": return <AdminRoleAccess />;
      case "money": return <AdminMoneyPage />;
      case "create-task": return <CreateTask />;
      case "announcements": return <AdminAnnouncements />;
      case "wallet-adjust": return <AdminWalletAdjust />;
      case "kyc-review": return <AdminKYCReview />;
      case "broadcast": return <AdminBroadcast />;
      case "reports": return <AdminReports />;
      case "system-logs": return <AdminSystemLogs />;
      case "post": return <AdminBlogPosts />;
      case "events": return <AdminEvents />;
      case "support": return <AdminSupport />;
      case "mailbox": return <AdminMailbox />;
      case "supabase-todo":
        if (!demoToolsEnabled || !SupabaseTODODashboardPage) return <AdminHome />;
        return (
          <Suspense fallback={<div className="py-8 text-center text-sm text-muted-foreground">Loading dashboard…</div>}>
            <SupabaseTODODashboardPage />
          </Suspense>
        );
      default: return <AdminHome />;
    }
  };

  const renderPage = () => {
    if (appRouteNotFound) {
      return (
        <div className="mx-auto max-w-xl rounded-2xl border bg-card p-6 text-center shadow-sm">
          <h2 className="text-xl font-semibold">Page not found</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            This route is not mapped for your current role.
          </p>
          <Button className="mt-4" onClick={() => navigateTab("home")}>
            Go to Dashboard
          </Button>
        </div>
      );
    }
    if (role === "user") return renderUserPage();
    if (role === "agent") return renderAgentPage();
    return renderAdminPage();
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <DesktopSidebar role={role} activeTab={activeTab} onTabChange={navigateTab} onLogout={handleLogout} />
      <MobileSidebar role={role} activeTab={activeTab} onTabChange={navigateTab} onLogout={handleLogout} open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          // BUG-01 fix: header search/filter were dead — onSearchClick/onFilterClick
          // were never wired. Each page renders its own working search/filter inline.
          // BUG-01 + P1: enable Create button only where a creation flow exists.
          showCreate={role === "admin" && activeTab === "tasks"}
          onCreateClick={role === "admin" && activeTab === "tasks" ? () => navigateTab("create-task") : undefined}
          userName={user.name}
          userEmail={user.email}
          // Display the role from the loaded profile (DB) rather than the
          // local routing state — keeps the header label in sync with the
          // actual signed-in account, even before role-state hydrates.
          userRole={user.role ?? role}
          userAvatar={user.avatar}
          showMenu={true}
          onMenuClick={() => setMobileMenuOpen(true)}
          onLogout={handleLogout}
          onNavigateToProfile={handleNavigateToProfile}
          onNavigateToSettings={handleNavigateToSettings}
          className={shellGutters}
        />

        <main className="min-w-0 flex-1 overflow-y-auto" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          {dataLoadError && (
            <div
              className={`${shellGutters} border-b border-destructive/30 bg-destructive/10 py-3 text-sm text-destructive`}
              role="alert"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{dataLoadError}</span>
                <Button variant="outline" size="sm" className="shrink-0 border-destructive/40" onClick={clearDataLoadError}>
                  Dismiss
                </Button>
              </div>
            </div>
          )}
          {/* Announcement Banner shown only for users */}
          {role === "user" && <AnnouncementBanner className={shellGutters} />}
          <div className={`${shellGutters} py-4 sm:py-5 lg:py-6`}>
            <Suspense fallback={<div className="py-8 text-center text-sm text-muted-foreground">Loading…</div>}>
              {renderPage()}
            </Suspense>
          </div>
        </main>

        <BottomNav role={role} activeTab={activeTab} onTabChange={navigateTab} />
        {role !== "admin" && (
          <Suspense fallback={null}>
            <SupportLauncher hideOnTabs={["help"]} />
          </Suspense>
        )}
        {demoToolsEnabled ? (
          <RoleSwitcher currentRole={role} onRoleChange={switchRole} />
        ) : (
          <DarkModeToggle />
        )}
      </div>

      {demoToolsEnabled && AuditTrackerPanel && (
        <Suspense fallback={null}>
          <AuditTrackerPanel />
        </Suspense>
      )}
    </div>
  );
}

// ─── Role Switcher (Demo Tool) ────────────────────────────────────────────────

function RoleSwitcher({ currentRole, onRoleChange }: { currentRole: UserRole; onRoleChange: (role: UserRole) => void }) {
  return (
    <div className="fixed bottom-[calc(3.75rem+env(safe-area-inset-bottom))] right-3 z-40 flex flex-col gap-2 md:bottom-4">
      <Button
        size="sm"
        variant="outline"
        className="gap-2 bg-card shadow-lg"
        onClick={() => {
          const roles: UserRole[] = ["user", "agent", "admin"];
          const currentIndex = roles.indexOf(currentRole);
          const nextRole = roles[(currentIndex + 1) % roles.length];
          onRoleChange(nextRole);
        }}
      >
        <RefreshCw className="size-3.5" />
        <span className="capitalize">{currentRole}</span>
      </Button>
      <DarkModeButton />
    </div>
  );
}

function DarkModeToggle() {
  return (
    <div className="fixed bottom-[calc(3.75rem+env(safe-area-inset-bottom))] right-3 z-40 md:bottom-4">
      <DarkModeButton />
    </div>
  );
}

function DarkModeButton() {
  const { theme, setTheme } = useTheme();
  return (
    <Button
      size="icon"
      variant="outline"
      className="bg-card shadow-lg"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
    >
      <Sun className="size-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute size-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
    </Button>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────

/**
 * Returns true when the current path belongs to the public marketing site
 * (Home, About, Contact, Terms, Privacy, Blog). These paths render outside
 * `AppProvider` so first-paint is instant for crawlers and unauthenticated
 * visitors.
 */
function isPublicSitePath(pathname: string): boolean {
  const p = normalizePathname(pathname);
  return (
    p === "/" ||
    p === "/about" ||
    p === "/contact" ||
    p === "/terms" ||
    p === "/privacy" ||
    p === "/blogs" ||
    p.startsWith("/blogs/")
  );
}

export default function App() {
  // Track pathname reactively so browser back/forward works between the
  // public site and the rest of the app.
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Public marketing pages are only on the main web domain. Native Android/iOS
  // always uses the in-app splash → sign-in flow (no marketing homepage).
  // Admin subdomain always lands on admin login.
  const showPublicSite =
    !isAdminSubdomain() && !isNativeApp() && isPublicSitePath(pathname);

  if (showPublicSite) {
    return (
      <ThemeProvider attribute="class" defaultTheme="light">
        <ErrorBoundary>
          <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading…</div>}>
            <PublicSite />
          </Suspense>
        </ErrorBoundary>
        <Toaster />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider attribute="class" defaultTheme="light">
      <AppProvider>
        <ErrorBoundary>
          <AppContent />
        </ErrorBoundary>
        <Toaster />
      </AppProvider>
    </ThemeProvider>
  );
}
