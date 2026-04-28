import { useState, useEffect, lazy, Suspense } from "react";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AppLoadingScreen } from "./components/AppLoadingScreen";
import { AppProvider, useApp } from "./contexts/AppContext";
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

// User Pages
import { UserHome } from "./pages/user/UserHome";
import { UserTasks } from "./pages/user/UserTasks";
import { TaskDetails } from "./pages/user/TaskDetails";
import { UserEarnings } from "./pages/user/UserEarnings";
import { UserWallet } from "./pages/user/UserWallet";
import { UserWithdraw } from "./pages/user/UserWithdraw";
import { UserReferral } from "./pages/user/UserReferral";
import { UserProfile } from "./pages/user/UserProfile";
import { UserNotifications } from "./pages/user/UserNotifications";
import { AgentUpgrade } from "./pages/user/AgentUpgrade";
import { UserLeaderboard } from "./pages/user/UserLeaderboard";
import { UserHelp } from "./pages/user/UserHelp";
import { UserActivity } from "./pages/user/UserActivity";

// Agent Pages
import { AgentHome } from "./pages/agent/AgentHome";
import { AgentDeposit } from "./pages/agent/AgentDeposit";
import { CreateTask } from "./pages/agent/CreateTask";
import { AgentReviews } from "./pages/agent/AgentReviews";
import { AgentTaskList } from "./pages/agent/AgentTaskList";
import { AgentWallet } from "./pages/agent/AgentWallet";
import { AgentReports } from "./pages/agent/AgentReports";
import { AgentSettings } from "./pages/agent/AgentSettings";

// Admin Pages
import { AdminHome } from "./pages/admin/AdminHome";
import { AdminUsers } from "./pages/admin/AdminUsers";
import { AdminAgents } from "./pages/admin/AdminAgents";
import { AdminTasks } from "./pages/admin/AdminTasks";
import { AdminSubmissions } from "./pages/admin/AdminSubmissions";
import { AdminDeposits } from "./pages/admin/AdminDeposits";
import { AdminWithdrawals } from "./pages/admin/AdminWithdrawals";
import { AdminTransactions } from "./pages/admin/AdminTransactions";
import { AdminReferrals } from "./pages/admin/AdminReferrals";
import { AdminCurrency } from "./pages/admin/AdminCurrency";
import { AdminRoleAccess } from "./pages/admin/AdminRoleAccess";
import { AdminFraud } from "./pages/admin/AdminFraud";
import { AdminSettings } from "./pages/admin/AdminSettings";
import { AdminMore } from "./pages/admin/AdminMore";
import { AdminAnnouncements } from "./pages/admin/AdminAnnouncements";
import { AdminWalletAdjust } from "./pages/admin/AdminWalletAdjust";
import { AdminKYCReview } from "./pages/admin/AdminKYCReview";
import { AdminBroadcast } from "./pages/admin/AdminBroadcast";
import { AdminReports } from "./pages/admin/AdminReports";
import { AdminSystemLogs } from "./pages/admin/AdminSystemLogs";

import { UserRole } from "./components/BottomNav";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./components/ui/tabs";
import { demoToolsEnabled } from "@/lib/appConfig";
import { toast } from "sonner";

const AuditTrackerPanel = demoToolsEnabled
  ? lazy(() => import("./components/AuditTracker").then((m) => ({ default: m.AuditTracker })))
  : null;

const SupabaseTODODashboardPage = demoToolsEnabled
  ? lazy(() => import("./components/SupabaseTODODashboard").then((m) => ({ default: m.SupabaseTODODashboard })))
  : null;

function normalizePathname(pathname: string): string {
  if (!pathname) return "/";
  const normalized = pathname.replace(/\/+$/, "");
  return normalized.length > 0 ? normalized : "/";
}

function authPathForStep(step: string): string {
  switch (step) {
    case "splash":
      return "/auth/splash";
    case "login":
      return "/auth/login";
    case "register":
      return "/auth/register";
    case "otp":
      return "/auth/otp";
    case "role-select":
      return "/auth/role-select";
    case "kyc":
      return "/auth/kyc";
    default:
      return "/auth/login";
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
    case "/auth/login":
      return "login";
    case "/auth/register":
      return adminHost ? "login" : "register";
    case "/auth/otp":
      return adminHost ? "login" : "otp";
    case "/auth/role-select":
      return adminHost ? "login" : "role-select";
    case "/auth/kyc":
      return adminHost ? "login" : "kyc";
    default:
      return null;
  }
}

function appPathFor(role: UserRole, tab: string): string {
  return `/app/${role}/${tab}`;
}

function tabFromAppPath(pathname: string, role: UserRole): { tab: string | null; invalid: boolean } {
  const path = normalizePathname(pathname);
  if (path === "/") {
    return { tab: "home", invalid: false };
  }
  const parts = path.split("/").filter(Boolean);
  if (parts[0] !== "app") {
    return { tab: null, invalid: true };
  }
  if (parts.length < 2) {
    return { tab: "home", invalid: false };
  }

  const roleSegment = parts[1];
  const tabSegment = parts[2] ?? "home";
  if (roleSegment !== role) {
    return { tab: "home", invalid: false };
  }
  return { tab: tabSegment, invalid: false };
}

// ─── Auth Flow ────────────────────────────────────────────────────────────────

function AuthFlow() {
  const { authStep, setAuthStep, beginRegistration, completeOnboarding, handleRegister, handleSkipAuth } = useApp();
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showPasswordResetVerify, setShowPasswordResetVerify] = useState(false);
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState("");
  const [registeredEmail, setRegisteredEmail] = useState<string>("");
  const [authRouteNotFound, setAuthRouteNotFound] = useState(false);
  const adminHost = isAdminSubdomain();

  useEffect(() => {
    const stepFromPath = authStepFromPath(window.location.pathname, adminHost);
    const path = normalizePathname(window.location.pathname);

    if (path.startsWith("/auth/") && !stepFromPath) {
      setAuthRouteNotFound(true);
      return;
    }

    setAuthRouteNotFound(false);
    if (stepFromPath && stepFromPath !== authStep) {
      setAuthStep(stepFromPath as typeof authStep);
    }
  }, [adminHost, authStep, setAuthStep]);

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
    const target = authPathForStep(authStep);
    const current = normalizePathname(window.location.pathname);
    if (current !== target) {
      window.history.replaceState({}, "", target);
    }
  }, [authStep]);

  if (authRouteNotFound) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm">
          <h2 className="text-xl font-semibold">Page not found</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            This auth route does not exist.
          </p>
          <Button className="mt-4" onClick={() => setAuthStep("login")}>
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
          setAuthStep("login");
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
        onBack={() => setShowForgotPassword(false)}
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
          <Splash onComplete={() => setAuthStep("login")} />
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
            if (!adminHost) setAuthStep("register");
          }}
          onNavigateToForgotPassword={() => {
            if (!adminHost) setShowForgotPassword(true);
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
            setAuthStep("otp");
          }}
          onNavigateToLogin={() => setAuthStep("login")}
        />
      );

    case "otp":
      return (
        <OTPVerification
          email={registeredEmail || "user@example.com"}
          purpose="verification"
          onBack={() => setAuthStep("register")}
          onVerified={() => setAuthStep("role-select")}
        />
      );

    case "role-select":
      return (
        <RoleSelection
          onSelectRole={(role) => handleRegister(role)}
        />
      );

    case "kyc":
      return (
        <KYCForm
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
      return <Splash onComplete={() => setAuthStep("login")} />;
  }
}

// ─── Main App Content ─────────────────────────────────────────────────────────

function AppContent() {
  const {
    role,
    activeTab,
    setActiveTab,
    currency,
    toggleCurrency,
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
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [appRouteNotFound, setAppRouteNotFound] = useState(false);
  const shellGutters = "px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12";

  useSpaRoute(authStep, role, activeTab);

  if (!authSessionResolved) {
    return <AppLoadingScreen message="Checking session…" />;
  }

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
      const isAppPath = path === "/" || path.startsWith("/app");
      if (!isAppPath) {
        setAppRouteNotFound(true);
        return;
      }

      const { tab, invalid } = tabFromAppPath(path, role);
      if (invalid || !tab) {
        setAppRouteNotFound(true);
        return;
      }

      setAppRouteNotFound(false);
      if (tab !== activeTab) {
        setActiveTab(tab);
      }
    };

    syncFromUrl();
    const onPopState = () => syncFromUrl();
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [authStep, role, activeTab, setActiveTab]);

  useEffect(() => {
    if (authStep !== "app" || appRouteNotFound) {
      return;
    }
    const target = appPathFor(role, activeTab);
    const current = normalizePathname(window.location.pathname);
    if (current !== target) {
      window.history.pushState({}, "", target);
    }
  }, [authStep, role, activeTab, appRouteNotFound]);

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

  if (remoteDataEnabled && isAuthenticated && !isDemoMode && !user.id) {
    return <AppLoadingScreen message="Loading your profile…" />;
  }

  // Prevent flash of non-admin content on admin subdomain while redirecting
  if (isAdminSubdomain() && role !== "admin") {
    return <AppLoadingScreen message="Redirecting to the main site…" />;
  }

  const handleNavigateToProfile = () => setActiveTab("profile");
  const handleNavigateToSettings = () => setActiveTab("settings");

  const renderUserPage = () => {
    switch (activeTab) {
      case "home": return <UserHome />;
      case "tasks": return <UserTasks />;
      case "task-details": return <TaskDetails onBack={() => setActiveTab("tasks")} />;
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
      default: return <AgentHome />;
    }
  };

  // Admin money tab = combined deposits+withdrawals
  const AdminMoneyPage = () => (
    <div className="space-y-4 pb-20 md:pb-6">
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
      case "more": return <AdminMore />;
      case "announcements": return <AdminAnnouncements />;
      case "wallet-adjust": return <AdminWalletAdjust />;
      case "kyc-review": return <AdminKYCReview />;
      case "broadcast": return <AdminBroadcast />;
      case "reports": return <AdminReports />;
      case "system-logs": return <AdminSystemLogs />;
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
          <Button className="mt-4" onClick={() => setActiveTab("home")}>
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
      <DesktopSidebar role={role} activeTab={activeTab} onTabChange={setActiveTab} onLogout={handleLogout} />
      <MobileSidebar role={role} activeTab={activeTab} onTabChange={setActiveTab} onLogout={handleLogout} open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          showSearch={activeTab === "tasks" || activeTab === "users"}
          showFilter={activeTab === "tasks" || activeTab === "users"}
          showCurrencyToggle={true}
          currency={currency}
          onCurrencyToggle={toggleCurrency}
          userName={user.name}
          userEmail={user.email}
          userRole={role}
          userAvatar={user.avatar}
          showMenu={true}
          onMenuClick={() => setMobileMenuOpen(true)}
          onLogout={handleLogout}
          onNavigateToProfile={handleNavigateToProfile}
          onNavigateToSettings={handleNavigateToSettings}
          className={shellGutters}
        />

        <main className="min-w-0 flex-1 overflow-y-auto">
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
          <div className={`${shellGutters} py-4 sm:py-5 lg:py-6`}>{renderPage()}</div>
        </main>

        <BottomNav role={role} activeTab={activeTab} onTabChange={setActiveTab} />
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
    <div className="fixed bottom-20 right-4 z-50 flex flex-col gap-2 md:bottom-4">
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
      <DarkModeToggle />
    </div>
  );
}

function DarkModeToggle() {
  return (
    <div className="fixed bottom-20 right-4 z-50 md:bottom-4">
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

export default function App() {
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
