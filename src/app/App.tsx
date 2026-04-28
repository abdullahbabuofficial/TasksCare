import { useState, useEffect } from "react";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AppProvider, useApp } from "./contexts/AppContext";
import { ThemeProvider, useTheme } from "next-themes";
import { Toaster } from "./components/ui/sonner";
import { isAdminSubdomain } from "@/lib/siteUrl";
import { TopBar } from "./components/TopBar";
import { BottomNav } from "./components/BottomNav";
import { DesktopSidebar } from "./components/DesktopSidebar";
import { MobileSidebar } from "./components/MobileSidebar";
import { AuditTracker } from "./components/AuditTracker";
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
import { SupabaseTODODashboard } from "./components/SupabaseTODODashboard";

import { UserRole } from "./components/BottomNav";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./components/ui/tabs";
import { demoToolsEnabled } from "@/lib/appConfig";
import { toast } from "sonner";

// ─── Auth Flow ────────────────────────────────────────────────────────────────

function AuthFlow() {
  const { authStep, setAuthStep, beginRegistration, completeOnboarding, handleRegister, handleSkipAuth } = useApp();
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showPasswordResetVerify, setShowPasswordResetVerify] = useState(false);
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState("");
  const [registeredEmail, setRegisteredEmail] = useState<string>("");
  const adminHost = isAdminSubdomain();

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

  if (adminHost && (showForgotPassword || showPasswordResetVerify)) {
    return null;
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
    return null;
  }

  if (adminHost && authStep !== "login" && authStep !== "app") {
    return null;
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
  const { role, activeTab, setActiveTab, currency, toggleCurrency, switchRole, user, authStep, handleLogout } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const shellGutters = "px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12";

  // On admin subdomain, redirect non-admin users back to the main site
  useEffect(() => {
    if (isAdminSubdomain() && authStep === "app" && role !== "admin") {
      window.location.replace("https://www.taskscare.com");
    }
  }, [authStep, role]);

  // Show auth flow if not authenticated
  if (authStep !== "app") {
    return <AuthFlow />;
  }

  // Prevent flash of non-admin content on admin subdomain while redirecting
  if (isAdminSubdomain() && role !== "admin") {
    return null;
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
        if (!demoToolsEnabled) return <AdminHome />;
        return <SupabaseTODODashboard />;
      default: return <AdminHome />;
    }
  };

  const renderPage = () => {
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
          showMenu={true}
          onMenuClick={() => setMobileMenuOpen(true)}
          onLogout={handleLogout}
          onNavigateToProfile={handleNavigateToProfile}
          onNavigateToSettings={handleNavigateToSettings}
          className={shellGutters}
        />

        <main className="min-w-0 flex-1 overflow-y-auto">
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

      {demoToolsEnabled && <AuditTracker />}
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
