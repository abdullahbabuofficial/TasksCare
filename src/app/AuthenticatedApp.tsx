import { useCallback, useState, useEffect, useRef, lazy, Suspense } from "react";
import { MotionConfig } from "motion/react";
import { Wrench } from "lucide-react";
import { toast } from "sonner";
import { AppLoadingScreen } from "./components/AppLoadingScreen";
import { AppProvider, useApp, type AuthStep } from "./contexts/AppContext";
import { clearAuthFlowStorage } from "@/lib/api/auth";
import { getRuntimePublicOrigin, isAdminSubdomain } from "@/lib/siteUrl";
import { stripBasePath } from "@/lib/siteConfig";
import { buildFullPath, type SpaAuthView } from "@/lib/spaRouteMeta";
import { useSpaRoute } from "@/lib/useSpaRoute";
import { TopBar } from "./components/TopBar";
import { BottomNav, type UserRole } from "./components/BottomNav";
import { DesktopSidebar } from "./components/DesktopSidebar";
import { MobileSidebar } from "./components/MobileSidebar";
import { AnnouncementBanner } from "./components/AnnouncementBanner";
import { Button } from "./components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./components/ui/tabs";
import { initWorkerPushNotifications } from "@/lib/pushNotifications";

// Auth Pages
import { Splash } from "./pages/auth/Splash";
import { Login } from "./pages/auth/Login";
import { Register } from "./pages/auth/Register";
import { OTPVerification } from "./pages/auth/OTPVerification";
import { RoleSelection } from "./pages/auth/RoleSelection";
import { KYCForm } from "./pages/auth/KYCForm";
import { ForgotPassword } from "./pages/auth/ForgotPassword";
import { PasswordResetVerify } from "./pages/auth/PasswordResetVerify";

const PublicNotFound = lazy(() =>
  import("./pages/public/PublicNotFound").then((m) => ({ default: m.PublicNotFound })),
);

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
const UserBlog = lazy(() => import("./pages/user/UserBlog").then((m) => ({ default: m.UserBlog })));
const UserEvents = lazy(() => import("./pages/user/UserEvents").then((m) => ({ default: m.UserEvents })));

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

type ResetStep = "none" | "request" | "verify";
type HistoryMode = "push" | "replace";

// Non-sensitive auth flow metadata persisted only in sessionStorage (never passwords).
const SESSION_REGISTERED_EMAIL_KEY = "tc_auth_registered_email";
const SESSION_EMAIL_VERIFIED_KEY = "tc_auth_email_verified";
const SESSION_RESET_EMAIL_KEY = "tc_auth_reset_email";
const OAUTH_ERROR_PARAMS = ["error", "error_code", "error_description"] as const;

const FULL_HEIGHT_FALLBACK = "min-h-screen supports-[min-height:100dvh]:min-h-dvh";

function readSessionString(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeSessionString(key: string, value: string): void {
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

function consumeOAuthErrorFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const error = params.get("error");
  const description = params.get("error_description");
  if (!error && !description) return null;

  for (const key of OAUTH_ERROR_PARAMS) {
    params.delete(key);
  }
  const nextSearch = params.toString();
  const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
  window.history.replaceState(window.history.state, "", nextUrl);

  const trimmedDescription = description?.trim();
  if (trimmedDescription) return trimmedDescription;
  if (error === "access_denied") return "Google sign-in was cancelled.";
  return "Google sign-in failed. Please try again.";
}

function authPathForStep(step: Exclude<AuthStep, "app">): string {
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
  }
}

function authStepFromPath(pathname: string, adminHost: boolean): Exclude<AuthStep, "app"> | null {
  const path = stripBasePath(pathname);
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
  const path = stripBasePath(pathname);
  return (
    path === "/sign-in" ||
    path === "/sign-up" ||
    path === "/forgot-password" ||
    path === "/forgot-password/verify" ||
    path === "/verify" ||
    path === "/choose-role" ||
    path === "/onboarding" ||
    path.startsWith("/auth/")
  );
}

function initialResetStepForPath(pathname: string, adminHost: boolean): ResetStep {
  if (adminHost) return "none";
  const path = stripBasePath(pathname);
  if (path === "/forgot-password") return "request";
  if (path === "/forgot-password/verify") {
    return readSessionString(SESSION_RESET_EMAIL_KEY) ? "verify" : "request";
  }
  return "none";
}

function initialAuthNotFoundForPath(pathname: string, adminHost: boolean): boolean {
  if (adminHost) return false;
  const path = stripBasePath(pathname);
  if (path === "/" || path === "/auth") return false;
  if (path === "/forgot-password" || path === "/forgot-password/verify") return false;
  return authStepFromPath(path, false) === null;
}

interface AuthGuardState {
  emailVerified: boolean;
  hasRegistrationDraft: boolean;
  hasPendingRegistration: boolean;
  hasPendingRole: boolean;
  hasResetEmail: boolean;
}

type ResolvedAuthTarget =
  | {
      kind: "step";
      step: Exclude<AuthStep, "app">;
      redirectTo?: string;
      clearStaleVerified?: boolean;
      sessionRefreshed?: boolean;
    }
  | {
      kind: "reset";
      resetStep: "request" | "verify";
      redirectTo?: string;
    }
  | {
      kind: "not-found";
    };

/**
 * Pure single-source-of-truth resolver for auth routes.
 * Called ONLY on mount and on `popstate` — never from competing `useEffect`s
 * that also write `window.history.replaceState` from stale `authStep` closures.
 */
function resolveAuthTarget(
  rawPathname: string,
  adminHost: boolean,
  guards: AuthGuardState,
): ResolvedAuthTarget {
  const path = stripBasePath(rawPathname);

  if (adminHost) {
    const isAdminAuthEntry =
      path === "/" || path === "/auth" || path.startsWith("/auth/");
    return {
      kind: "step",
      step: "login",
      redirectTo: isAdminAuthEntry ? "/sign-in" : undefined,
    };
  }

  if (path === "/forgot-password") {
    return { kind: "reset", resetStep: "request" };
  }

  if (path === "/forgot-password/verify") {
    if (guards.hasResetEmail) {
      return { kind: "reset", resetStep: "verify" };
    }
    return { kind: "reset", resetStep: "request", redirectTo: "/forgot-password" };
  }

  const mappedStep = authStepFromPath(path, false);
  if (!mappedStep) {
    return { kind: "not-found" };
  }

  if (mappedStep === "role-select" || mappedStep === "kyc") {
    if (!guards.hasPendingRegistration) {
      return {
        kind: "step",
        step: "register",
        redirectTo: "/sign-up",
        clearStaleVerified: true,
        sessionRefreshed: guards.hasRegistrationDraft || guards.emailVerified,
      };
    }
    if (!guards.emailVerified) {
      return { kind: "step", step: "otp", redirectTo: "/verify" };
    }
    if (mappedStep === "kyc" && !guards.hasPendingRole) {
      return { kind: "step", step: "role-select", redirectTo: "/choose-role" };
    }
  }

  return { kind: "step", step: mappedStep };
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
    post: "/post",
    events: "/events",
    support: "/support",
    mailbox: "/mailbox",
    notifications: "/notifications",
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
  const path = stripBasePath(pathname);
  if (path === "/") {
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
    roles: "role-access",
    role: "role-access",
    "role-access": "role-access",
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
    post: "post",
    posts: "post",
    blog: "post",
    blogs: "post",
    events: "events",
    event: "events",
    support: "support",
    desk: "support",
    mailbox: "mailbox",
    inbox: "mailbox",
    notifications: "notifications",
    notification: "notifications",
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
    notification: "notifications",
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
    notifications: "notifications",
    notification: "notifications",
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

function updateBrowserHistory(path: string, mode: HistoryMode): void {
  const target = stripBasePath(path);
  const current = stripBasePath(window.location.pathname);
  if (current === target) return;
  const fullTarget = buildFullPath(target);
  if (mode === "push") {
    window.history.pushState({}, "", fullTarget);
  } else {
    window.history.replaceState({}, "", fullTarget);
  }
}

// ─── Small Shared Shell Controls ──────────────────────────────────────────────

function SpaRouteSync({
  authStep,
  role,
  activeTab,
  authView,
}: {
  authStep: AuthStep;
  role: UserRole;
  activeTab: string;
  authView?: SpaAuthView;
}) {
  useSpaRoute(authStep, role, activeTab, authView);
  return null;
}

function GuardedActionButton({
  onAction,
  label,
  variant,
  size,
  className,
}: {
  onAction: () => Promise<void> | void;
  label: string;
  variant?: "default" | "outline";
  size?: "default" | "sm";
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const lockRef = useRef(false);

  const handleClick = async () => {
    if (lockRef.current) return;
    lockRef.current = true;
    setBusy(true);
    try {
      await onAction();
    } finally {
      lockRef.current = false;
      setBusy(false);
    }
  };

  return (
    <Button
      variant={variant}
      size={size}
      loading={busy}
      className={className}
      onClick={() => void handleClick()}
    >
      {label}
    </Button>
  );
}

function RetryProfileButton({ onRetry }: { onRetry: () => Promise<void> }) {
  return <GuardedActionButton label="Retry" onAction={onRetry} />;
}

function SignOutButton({ onSignOut }: { onSignOut: () => Promise<void> }) {
  return <GuardedActionButton label="Sign out" variant="outline" onAction={onSignOut} />;
}

function AdminMoneyPage() {
  return (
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
}

// ─── Auth Flow ────────────────────────────────────────────────────────────────

interface AuthFlowProps {
  resetStep: ResetStep;
  setResetStep: (step: ResetStep) => void;
  authRouteNotFound: boolean;
  setAuthRouteNotFound: (value: boolean) => void;
  exitedFromApp: boolean;
}

function AuthFlow({
  resetStep,
  setResetStep,
  authRouteNotFound,
  setAuthRouteNotFound,
  exitedFromApp,
}: AuthFlowProps) {
  const {
    authStep,
    setAuthStep,
    beginRegistration,
    setRegistrationToken,
    completeOnboarding,
    handleRegister,
    pendingRegistration,
    pendingRole,
    registrationEnabled,
  } = useApp();

  const [forgotPasswordEmail, setForgotPasswordEmail] = useState(() =>
    readSessionString(SESSION_RESET_EMAIL_KEY),
  );
  const [registeredEmail, setRegisteredEmail] = useState(() =>
    readSessionString(SESSION_REGISTERED_EMAIL_KEY),
  );
  const [emailVerified, setEmailVerified] = useState(
    () => readSessionString(SESSION_EMAIL_VERIFIED_KEY) === "1",
  );
  const adminHost = isAdminSubdomain();
  const hasPendingRegistration = Boolean(pendingRegistration?.email);
  const hasRegistrationDraft = Boolean(registeredEmail || pendingRegistration?.email);

  const guardStateRef = useRef<AuthGuardState>({
    emailVerified,
    hasRegistrationDraft,
    hasPendingRegistration,
    hasPendingRole: Boolean(pendingRole),
    hasResetEmail: Boolean(forgotPasswordEmail),
  });
  guardStateRef.current = {
    emailVerified,
    hasRegistrationDraft,
    hasPendingRegistration,
    hasPendingRole: Boolean(pendingRole),
    hasResetEmail: Boolean(forgotPasswordEmail),
  };

  const exitedFromAppRef = useRef(exitedFromApp);
  const sessionRefreshToastRef = useRef(false);
  const [routeAnnouncement, setRouteAnnouncement] = useState("");
  const hasMountedViewRef = useRef(false);
  const prevAuthViewKeyRef = useRef("");

  const notifySessionRefreshed = useCallback(() => {
    if (sessionRefreshToastRef.current) return;
    sessionRefreshToastRef.current = true;
    toast.info("Your session refreshed — please re-enter your details to continue.");
  }, []);

  const navigateAuthStep = useCallback(
    (step: Exclude<AuthStep, "app">, mode: HistoryMode = "push") => {
      updateBrowserHistory(authPathForStep(step), mode);
      setAuthRouteNotFound(false);
      setResetStep("none");
      setAuthStep(step);
    },
    [setAuthRouteNotFound, setAuthStep, setResetStep],
  );

  const openResetStep = useCallback(
    (step: "request" | "verify", mode: HistoryMode = "push") => {
      const target = step === "verify" ? "/forgot-password/verify" : "/forgot-password";
      updateBrowserHistory(target, mode);
      setAuthRouteNotFound(false);
      setResetStep(step);
      setAuthStep("login");
    },
    [setAuthRouteNotFound, setAuthStep, setResetStep],
  );

  const syncFromLocation = useCallback(
    (rawPathname: string) => {
      const resolved = resolveAuthTarget(rawPathname, adminHost, guardStateRef.current);

      if (resolved.kind === "not-found") {
        setResetStep("none");
        setAuthRouteNotFound(true);
        return;
      }

      if (resolved.kind === "reset") {
        if (resolved.redirectTo) {
          updateBrowserHistory(resolved.redirectTo, "replace");
        }
        setAuthRouteNotFound(false);
        setResetStep(resolved.resetStep);
        setAuthStep("login");
        return;
      }

      if (resolved.clearStaleVerified) {
        writeSessionString(SESSION_EMAIL_VERIFIED_KEY, "");
        setEmailVerified(false);
        guardStateRef.current.emailVerified = false;
      }

      if (resolved.sessionRefreshed) {
        notifySessionRefreshed();
      }

      if (resolved.redirectTo) {
        updateBrowserHistory(resolved.redirectTo, "replace");
      }
      setAuthRouteNotFound(false);
      setResetStep("none");
      setAuthStep(resolved.step);
    },
    [adminHost, notifySessionRefreshed, setAuthRouteNotFound, setAuthStep, setResetStep],
  );

  // Sync URL -> auth state strictly on mount and on browser Back/Forward (`popstate`).
  // Never add `authStep` to this dependency array.
  useEffect(() => {
    if (exitedFromAppRef.current) {
      exitedFromAppRef.current = false;
      clearAuthFlowStorage();
      setRegisteredEmail("");
      setEmailVerified(false);
      setForgotPasswordEmail("");
      guardStateRef.current = {
        emailVerified: false,
        hasRegistrationDraft: false,
        hasPendingRegistration: false,
        hasPendingRole: false,
        hasResetEmail: false,
      };
      navigateAuthStep("login", "replace");
    } else {
      syncFromLocation(window.location.pathname);
    }

    const onPopState = () => {
      syncFromLocation(window.location.pathname);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [navigateAuthStep, syncFromLocation]);

  // Actively recover if any guarded onboarding/reset step lacks its required in-memory
  // prerequisites (e.g. after a page reload) so we never deadlock on "Redirecting…".
  useEffect(() => {
    if (adminHost || authRouteNotFound) return;

    if (resetStep === "verify" && !forgotPasswordEmail) {
      openResetStep("request", "replace");
      return;
    }

    if (resetStep !== "none") return;

    if (authStep === "role-select" && (!emailVerified || !hasPendingRegistration)) {
      if (!hasPendingRegistration) {
        writeSessionString(SESSION_EMAIL_VERIFIED_KEY, "");
        setEmailVerified(false);
        guardStateRef.current.emailVerified = false;
        notifySessionRefreshed();
        navigateAuthStep("register", "replace");
      } else {
        navigateAuthStep("otp", "replace");
      }
      return;
    }

    if (authStep === "kyc" && (!emailVerified || !hasPendingRegistration || !pendingRole)) {
      if (!hasPendingRegistration) {
        writeSessionString(SESSION_EMAIL_VERIFIED_KEY, "");
        setEmailVerified(false);
        guardStateRef.current.emailVerified = false;
        notifySessionRefreshed();
        navigateAuthStep("register", "replace");
      } else if (!emailVerified) {
        navigateAuthStep("otp", "replace");
      } else {
        navigateAuthStep("role-select", "replace");
      }
    }
  }, [
    adminHost,
    authRouteNotFound,
    authStep,
    emailVerified,
    forgotPasswordEmail,
    hasPendingRegistration,
    navigateAuthStep,
    notifySessionRefreshed,
    openResetStep,
    pendingRole,
    resetStep,
  ]);

  const currentAuthViewKey = authRouteNotFound
    ? "not-found"
    : !adminHost && resetStep !== "none"
      ? `reset:${resetStep}`
      : adminHost
        ? "admin-login"
        : authStep;

  // Announce auth step transitions and move focus to #main-content (skip initial mount).
  useEffect(() => {
    if (!hasMountedViewRef.current) {
      hasMountedViewRef.current = true;
      prevAuthViewKeyRef.current = currentAuthViewKey;
      return;
    }
    if (prevAuthViewKeyRef.current === currentAuthViewKey) return;
    prevAuthViewKeyRef.current = currentAuthViewKey;

    const labels: Record<string, string> = {
      splash: "Welcome",
      login: "Sign in",
      "admin-login": "Admin sign in",
      register: "Create account",
      otp: "Verify your account",
      "role-select": "Choose your role",
      kyc: "Complete your profile",
      "reset:request": "Forgot password",
      "reset:verify": "Reset your password",
      "not-found": "Page not found",
    };
    const label = labels[currentAuthViewKey] ?? "TasksCare";
    setRouteAnnouncement(`Navigated to ${label}`);

    const rafId = window.requestAnimationFrame(() => {
      const mainEl = document.getElementById("main-content");
      mainEl?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [currentAuthViewKey]);

  const renderAuthContent = () => {
    if (authRouteNotFound) {
      return (
        <main
          id="main-content"
          tabIndex={-1}
          className={`flex ${FULL_HEIGHT_FALLBACK} items-center justify-center bg-background focus:outline-none`}
        >
          <Suspense fallback={<AppLoadingScreen message="Loading…" />}>
            <PublicNotFound />
          </Suspense>
        </main>
      );
    }

    if (!adminHost && resetStep === "verify") {
      if (!forgotPasswordEmail) {
        return <AppLoadingScreen message="Redirecting…" />;
      }
      return (
        <PasswordResetVerify
          email={forgotPasswordEmail}
          onBack={() => openResetStep("request", "replace")}
          onComplete={() => {
            setForgotPasswordEmail("");
            writeSessionString(SESSION_RESET_EMAIL_KEY, "");
            guardStateRef.current.hasResetEmail = false;
            navigateAuthStep("login", "replace");
            toast.success("Password updated successfully. Please sign in with your new password.", {
              duration: 5000,
            });
          }}
        />
      );
    }

    if (!adminHost && resetStep === "request") {
      return (
        <ForgotPassword
          onBack={() => navigateAuthStep("login", "push")}
          onSent={(email) => {
            setForgotPasswordEmail(email);
            writeSessionString(SESSION_RESET_EMAIL_KEY, email);
            guardStateRef.current.hasResetEmail = true;
            openResetStep("verify", "push");
          }}
        />
      );
    }

    // On admin subdomain, always show the admin sign-in view.
    if (adminHost) {
      return (
        <Login
          onLogin={() => setAuthStep("app")}
          onNavigateToRegister={() => {}}
          onNavigateToForgotPassword={() => {}}
          hideRegister
          hideForgotPassword
          hideGoogleSignIn
          eyebrow="Admin Portal"
          heroTitle="TasksCare Operations"
          heroSubtitle="Manage platform queues, payouts, and security from one unified control plane."
          title="Admin sign in"
          subtitle="Authorized administrators only"
        />
      );
    }

    // Guard onboarding steps while the recovery effect redirects cleanly.
    if (authStep === "role-select" && (!emailVerified || !hasPendingRegistration)) {
      return <AppLoadingScreen message="Redirecting…" />;
    }

    if (authStep === "kyc" && (!emailVerified || !hasPendingRegistration || !pendingRole)) {
      return <AppLoadingScreen message="Redirecting…" />;
    }

    switch (authStep) {
      case "splash":
        return (
          <div className="relative">
            <Splash onComplete={() => navigateAuthStep("login", "replace")} />
          </div>
        );

      case "login":
        return (
          <Login
            onLogin={() => setAuthStep("app")}
            onNavigateToRegister={() => navigateAuthStep("register", "push")}
            onNavigateToForgotPassword={() => openResetStep("request", "push")}
            hideRegister={!registrationEnabled}
            hideForgotPassword={false}
            registrationEnabled={registrationEnabled}
          />
        );

      case "register":
        if (!registrationEnabled) {
          return (
            <main
              id="main-content"
              tabIndex={-1}
              className={`flex ${FULL_HEIGHT_FALLBACK} flex-col items-center justify-center gap-4 bg-background px-6 text-center focus:outline-none`}
            >
              <h1 className="text-lg font-semibold">Sign-ups are paused</h1>
              <p className="max-w-md text-sm text-muted-foreground">
                New account registration is temporarily disabled. Please check back soon, or sign in if you already have an account.
              </p>
              <Button onClick={() => navigateAuthStep("login", "push")}>Go to sign in</Button>
            </main>
          );
        }
        return (
          <Register
            onRegister={(registration) => {
              sessionRefreshToastRef.current = false;
              beginRegistration(registration);
              setRegisteredEmail(registration.email);
              writeSessionString(SESSION_REGISTERED_EMAIL_KEY, registration.email);
              setEmailVerified(false);
              writeSessionString(SESSION_EMAIL_VERIFIED_KEY, "");
              guardStateRef.current.hasRegistrationDraft = true;
              guardStateRef.current.hasPendingRegistration = true;
              guardStateRef.current.emailVerified = false;
              navigateAuthStep("otp", "push");
            }}
            onNavigateToLogin={() => navigateAuthStep("login", "push")}
          />
        );

      case "otp":
        return (
          <OTPVerification
            email={hasPendingRegistration ? registeredEmail || undefined : undefined}
            sessionRefreshed={!hasPendingRegistration && Boolean(registeredEmail)}
            purpose="verification"
            onBack={() => navigateAuthStep("register", "replace")}
            onNavigateToLogin={() => navigateAuthStep("login", "replace")}
            onVerified={(registrationToken) => {
              setEmailVerified(true);
              writeSessionString(SESSION_EMAIL_VERIFIED_KEY, "1");
              guardStateRef.current.emailVerified = true;
              setRegistrationToken(registrationToken);
              navigateAuthStep("role-select", "push");
            }}
          />
        );

      case "role-select":
        return (
          <RoleSelection
            onSelectRole={(selectedRole) => {
              guardStateRef.current.hasPendingRole = true;
              handleRegister(selectedRole);
              updateBrowserHistory(authPathForStep("kyc"), "push");
            }}
          />
        );

      case "kyc":
        return (
          <KYCForm
            initialFullName={pendingRegistration?.fullName}
            onBack={() => navigateAuthStep("role-select", "replace")}
            onComplete={async (data) => {
              try {
                const result = await completeOnboarding(data);
                clearAuthFlowStorage();
                if (!data) {
                  toast.success("Account created! You can finish KYC anytime in Profile settings.");
                } else if (!result?.kycIncomplete && !result?.warning) {
                  toast.success("Account created successfully");
                }
              } catch (error) {
                // KYCForm surfaces the user-facing error toast; rethrow without double-toasting.
                console.error("Failed to complete onboarding:", error);
                throw error;
              }
            }}
          />
        );

      default:
        return <Splash onComplete={() => navigateAuthStep("login", "replace")} />;
    }
  };

  return (
    <>
      <div role="status" aria-live="polite" className="sr-only">
        {routeAnnouncement}
      </div>
      {renderAuthContent()}
    </>
  );
}

// ─── Main App Content ─────────────────────────────────────────────────────────

function AppContent() {
  const {
    role,
    activeTab,
    setActiveTab,
    user,
    authStep,
    handleLogout,
    authSessionResolved,
    isAuthenticated,
    remoteDataEnabled,
    hasSessionWithoutProfile,
    maintenanceMode,
    refreshProfile,
    refreshData,
    dataLoadError,
    clearDataLoadError,
    setSelectedTaskId,
  } = useApp();
  const adminHost = isAdminSubdomain();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [appRouteNotFound, setAppRouteNotFound] = useState(false);
  const [resetStep, setResetStep] = useState<ResetStep>(() =>
    initialResetStepForPath(window.location.pathname, adminHost),
  );
  const [authRouteNotFound, setAuthRouteNotFound] = useState<boolean>(() =>
    initialAuthNotFoundForPath(window.location.pathname, adminHost),
  );
  const activeTabRef = useRef(activeTab);
  const skipNextRouteWriteRef = useRef(false);
  const prevAuthStepRef = useRef<AuthStep>(authStep);
  const oauthErrorHandledRef = useRef(false);
  const mainRef = useRef<HTMLElement | null>(null);
  const shellGutters =
    "pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] lg:px-8 xl:px-10 2xl:px-12";
  const topBarGutters =
    "sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] lg:px-8 xl:px-10 2xl:px-12";

  const exitedFromApp = prevAuthStepRef.current === "app" && authStep !== "app";

  useEffect(() => {
    prevAuthStepRef.current = authStep;
  }, [authStep]);

  // Surface and strip Google OAuth `?error=` / `?error_description=` query params once on mount.
  useEffect(() => {
    if (oauthErrorHandledRef.current) return;
    oauthErrorHandledRef.current = true;
    const message = consumeOAuthErrorFromUrl();
    if (message) {
      toast.error(message, { duration: 6000 });
    }
  }, []);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Reset scroll position when switching tabs so the next page always opens at the top.
  useEffect(() => {
    if (authStep !== "app") return;
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [activeTab, authStep]);

  // Clear transient auth/reset metadata once signed in.
  useEffect(() => {
    if (authStep === "app") {
      clearAuthFlowStorage();
      setResetStep("none");
      setAuthRouteNotFound(false);
    }
  }, [authStep]);

  // On admin subdomain, redirect non-admin users back to the main site.
  useEffect(() => {
    if (adminHost && authStep === "app" && role !== "admin") {
      window.location.replace(getRuntimePublicOrigin());
    }
  }, [adminHost, authStep, role]);

  useEffect(() => {
    if (authStep !== "app") {
      setAppRouteNotFound(false);
      return;
    }

    const syncFromUrl = () => {
      const path = stripBasePath(window.location.pathname);

      if (isAuthRoutePath(path)) {
        const target = appPathFor(role, "home");
        const currentTab = activeTabRef.current;
        window.history.replaceState({}, "", buildFullPath(target));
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
    const current = stripBasePath(window.location.pathname);
    if (current !== target) {
      window.history.pushState({}, "", buildFullPath(target));
    }
  }, [authStep, role, activeTab, appRouteNotFound]);

  const navigateTab = useCallback(
    (tab: string) => {
      const target = appPathFor(role, tab);
      const current = stripBasePath(window.location.pathname);
      activeTabRef.current = tab;
      skipNextRouteWriteRef.current = false;
      setAppRouteNotFound(false);
      if (current !== target) {
        window.history.pushState({}, "", buildFullPath(target));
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
    if (authStep !== "app" || !remoteDataEnabled || !isAuthenticated) return;
    const pushOk =
      role === "user" || role === "agent"
        ? user.notificationPrefs?.push !== false && user.notificationPrefs?.tasks !== false
        : user.notificationPrefs?.push !== false;
    void initWorkerPushNotifications({ enabled: pushOk, role });
  }, [
    authStep,
    remoteDataEnabled,
    isAuthenticated,
    role,
    user.notificationPrefs?.push,
    user.notificationPrefs?.tasks,
    user.id,
  ]);

  const authView: SpaAuthView | undefined =
    authStep === "app"
      ? undefined
      : resetStep !== "none"
        ? "forgot-password"
        : authRouteNotFound
          ? "not-found"
          : undefined;

  if (!authSessionResolved) {
    return <AppLoadingScreen message="Checking session…" />;
  }

  // Show auth flow if not authenticated
  if (authStep !== "app") {
    return (
      <>
        <SpaRouteSync authStep={authStep} role={role} activeTab={activeTab} authView={authView} />
        <AuthFlow
          resetStep={resetStep}
          setResetStep={setResetStep}
          authRouteNotFound={authRouteNotFound}
          setAuthRouteNotFound={setAuthRouteNotFound}
          exitedFromApp={exitedFromApp}
        />
      </>
    );
  }

  if (remoteDataEnabled && isAuthenticated && hasSessionWithoutProfile) {
    return (
      <>
        <SpaRouteSync authStep={authStep} role={role} activeTab={activeTab} />
        <main id="main-content" className={`flex ${FULL_HEIGHT_FALLBACK} flex-col items-center justify-center gap-4 bg-background px-6 text-center`}>
          <h1 className="text-lg font-semibold">Account setup incomplete</h1>
          <p className="max-w-md text-sm text-muted-foreground">
            You&apos;re signed in, but no profile was found in the database. This can happen if onboarding did not finish or row-level security blocked the read. Try again or sign out and contact support.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <RetryProfileButton onRetry={refreshProfile} />
            <SignOutButton onSignOut={handleLogout} />
          </div>
        </main>
      </>
    );
  }

  // Prevent flash of non-admin content on admin subdomain while redirecting
  if (adminHost && role !== "admin") {
    return <AppLoadingScreen message="Redirecting to the main site…" />;
  }

  // Admin-controlled maintenance mode: admins keep full access to operate the
  // platform; everyone else sees a maintenance notice instead of the app.
  if (maintenanceMode && role !== "admin") {
    return (
      <>
        <SpaRouteSync authStep={authStep} role={role} activeTab={activeTab} />
        <main id="main-content" className={`flex ${FULL_HEIGHT_FALLBACK} flex-col items-center justify-center gap-4 bg-background px-6 text-center`}>
          <Wrench className="size-10 text-muted-foreground" aria-hidden="true" />
          <h1 className="text-lg font-semibold">We&apos;ll be right back</h1>
          <p className="max-w-md text-sm text-muted-foreground">
            TasksCare is temporarily down for scheduled maintenance. Your balance and data are safe. Please check back shortly.
          </p>
          <SignOutButton onSignOut={handleLogout} />
        </main>
      </>
    );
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
      case "notifications": return <UserNotifications />;
      case "blogs": return <UserBlog />;
      default: return <AgentHome />;
    }
  };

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
      case "notifications": return <UserNotifications />;
      default: return <AdminHome />;
    }
  };

  const renderPage = () => {
    if (appRouteNotFound) {
      return (
        <div className="mx-auto max-w-xl rounded-2xl border bg-card p-6 text-center shadow-sm">
          <h1 className="text-xl font-semibold">Page not found</h1>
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

  const supportLauncherHiddenTabs = [
    "help",
    "task-details",
    "withdraw",
    "create-task",
    "deposit",
    "settings",
  ];
  const hasSupportLauncher = role !== "admin";
  const isSupportLauncherVisible =
    hasSupportLauncher && !supportLauncherHiddenTabs.includes(activeTab);

  return (
    <div className="flex h-screen supports-[height:100dvh]:h-dvh overflow-hidden bg-background">
      <SpaRouteSync authStep={authStep} role={role} activeTab={activeTab} />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
      >
        Skip to main content
      </a>

      <DesktopSidebar role={role} activeTab={activeTab} onTabChange={navigateTab} onLogout={handleLogout} />
      <MobileSidebar
        role={role}
        activeTab={activeTab}
        onTabChange={navigateTab}
        onLogout={handleLogout}
        open={mobileMenuOpen}
        onOpenChange={setMobileMenuOpen}
        userName={user.name}
        userEmail={user.email}
        userAvatar={user.avatar}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          showCreate={role === "admin" && activeTab === "tasks"}
          onCreateClick={role === "admin" && activeTab === "tasks" ? () => navigateTab("create-task") : undefined}
          userName={user.name}
          userEmail={user.email}
          userRole={user.role ?? role}
          userAvatar={user.avatar}
          showMenu={true}
          onMenuClick={() => setMobileMenuOpen(true)}
          onLogoClick={() => navigateTab("home")}
          onLogout={handleLogout}
          onNavigateToProfile={handleNavigateToProfile}
          onNavigateToSettings={handleNavigateToSettings}
          className={topBarGutters}
        />

        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className={`min-w-0 flex-1 overflow-y-auto scroll-pt-4 scroll-pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:scroll-pb-6 focus:outline-none ${
            isSupportLauncherVisible
              ? "pb-[calc(10rem+env(safe-area-inset-bottom,0px))] [@media(max-height:440px)]:pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-24"
              : "pb-[calc(6rem+env(safe-area-inset-bottom,0px))] [@media(max-height:440px)]:pb-[max(1rem,env(safe-area-inset-bottom,0px))] md:pb-6"
          }`}
        >
          {dataLoadError && (
            <div
              className={`${shellGutters} border-b border-destructive/30 bg-destructive/10 py-3 text-sm text-destructive-text`}
              role="alert"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{dataLoadError}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <GuardedActionButton
                    label="Retry"
                    variant="outline"
                    size="sm"
                    className="shrink-0 border-destructive/40"
                    onAction={refreshData}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0 border-destructive/40"
                    onClick={clearDataLoadError}
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            </div>
          )}
          {role === "user" && <AnnouncementBanner className={shellGutters} />}
          <div className={`${shellGutters} py-4 sm:py-5 lg:py-6`}>
            <Suspense
              fallback={
                <div
                  role="status"
                  aria-live="polite"
                  className="py-8 text-center text-sm text-muted-foreground"
                >
                  Loading…
                </div>
              }
            >
              {renderPage()}
            </Suspense>
          </div>
        </main>

        <BottomNav role={role} activeTab={activeTab} onTabChange={navigateTab} />
        {hasSupportLauncher && (
          <Suspense fallback={null}>
            <SupportLauncher hideOnTabs={supportLauncherHiddenTabs} />
          </Suspense>
        )}
      </div>
    </div>
  );
}

// ─── Authenticated / Auth Shell Export ────────────────────────────────────────

export function AuthenticatedApp() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <AppContent />
      </AppProvider>
    </MotionConfig>
  );
}

export default AuthenticatedApp;
