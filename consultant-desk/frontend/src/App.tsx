import { useState } from "react";
import { Toaster } from "sonner";
import { AlertTriangle, Loader2, LogOut, RefreshCcw, ShieldX } from "lucide-react";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { LoginPage } from "@/auth/LoginPage";
import { NotConsultant } from "@/components/NotConsultant";
import { DeskShell } from "@/components/DeskShell";
import { InboxPage } from "@/pages/InboxPage";
import { TicketPage } from "@/pages/TicketPage";
import { EmptyTicketState } from "@/components/EmptyTicketState";
import { useDeskTicketUrlSync } from "@/hooks/useDeskTicketUrlSync";

function Gate() {
  const {
    session,
    profile,
    loading,
    profileLoaded,
    profileError,
    refreshProfile,
    signOut,
  } = useAuth();
  const [retrying, setRetrying] = useState(false);

  async function handleRetry() {
    setRetrying(true);
    try {
      await refreshProfile();
    } finally {
      setRetrying(false);
    }
  }

  if (loading) {
    return (
      <main
        id="main-content"
        role="status"
        aria-live="polite"
        className="min-h-dvh flex items-center justify-center bg-[#0a0e1a] text-slate-400 px-4"
      >
        <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#3d8bff]" aria-hidden="true" /> Loading…
      </main>
    );
  }

  if (!session) return <LoginPage />;

  if (!profileLoaded && !profileError) {
    return (
      <main
        id="main-content"
        role="status"
        aria-live="polite"
        className="min-h-dvh flex items-center justify-center bg-[#0a0e1a] text-slate-400 px-4"
      >
        <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#3d8bff]" aria-hidden="true" /> Loading profile…
      </main>
    );
  }

  if (profileError || !profile) {
    return (
      <div className="min-h-dvh desk-auth-backdrop pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-[max(0.5rem,env(safe-area-inset-top,0px))] focus:left-[max(0.5rem,env(safe-area-inset-left,0px))] focus:z-50 focus:rounded-lg focus:bg-[#0057d9] focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
        >
          Skip to main content
        </a>
        <main
          id="main-content"
          tabIndex={-1}
          className="min-h-dvh flex items-center justify-center px-4 py-8 focus:outline-none"
        >
          <div className="max-w-md w-full bg-[#0f1729] border border-[#1c2541] rounded-2xl p-6 shadow-2xl text-center">
            <div className="mx-auto mb-3.5 size-12 rounded-2xl bg-rose-500/15 ring-1 ring-rose-400/35 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-rose-300" aria-hidden="true" />
            </div>
            <h1 className="font-display text-lg font-semibold text-slate-100">
              Couldn&rsquo;t load your profile
            </h1>
            <p role="alert" className="text-sm text-slate-400 mt-2 leading-relaxed">
              {profileError ??
                "No consultant profile was found for this account. Try again or sign out."}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={retrying}
                onClick={() => void handleRetry()}
                className="min-h-11 inline-flex items-center justify-center gap-2 bg-[#0057d9] hover:bg-[#1a6ef0] disabled:opacity-60 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                {retrying ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCcw className="w-4 h-4" aria-hidden="true" />
                )}
                Retry
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="min-h-11 inline-flex items-center justify-center gap-2 border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-slate-100 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (profile.role !== "consultant" && profile.role !== "admin") {
    return <NotConsultant />;
  }

  if (profile.status !== "active") {
    return (
      <div className="min-h-dvh desk-auth-backdrop pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-[max(0.5rem,env(safe-area-inset-top,0px))] focus:left-[max(0.5rem,env(safe-area-inset-left,0px))] focus:z-50 focus:rounded-lg focus:bg-[#0057d9] focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
        >
          Skip to main content
        </a>
        <main
          id="main-content"
          tabIndex={-1}
          className="min-h-dvh flex items-center justify-center px-4 py-8 focus:outline-none"
        >
          <div className="max-w-md w-full bg-[#0f1729] border border-[#1c2541] rounded-2xl p-6 shadow-2xl text-center">
            <div className="mx-auto mb-3.5 size-12 rounded-2xl bg-rose-500/15 ring-1 ring-rose-400/35 flex items-center justify-center">
              <ShieldX className="w-6 h-6 text-rose-300" aria-hidden="true" />
            </div>
            <h1 className="font-display text-lg font-semibold text-slate-100">Account suspended</h1>
            <p className="text-sm text-slate-400 mt-2 leading-relaxed">
              Access for <span className="text-slate-200">{profile.email ?? "this account"}</span>{" "}
              is currently suspended (status{" "}
              <code className="text-rose-300">{profile.status ?? "inactive"}</code>). Contact a
              TasksCare administrator if you believe this is a mistake.
            </p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="mt-5 min-h-11 inline-flex items-center justify-center gap-2 border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-slate-100 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </main>
      </div>
    );
  }

  return <Desk />;
}

function Desk() {
  const [ticketId, setTicketId] = useDeskTicketUrlSync();
  return (
    <DeskShell>
      <InboxPage
        selectedId={ticketId}
        onSelect={setTicketId}
        hiddenOnMobile={!!ticketId}
      />
      {ticketId ? (
        <TicketPage ticketId={ticketId} onBack={() => setTicketId(null)} />
      ) : (
        <EmptyTicketState />
      )}
    </DeskShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
      <Toaster
        theme="dark"
        position="top-right"
        toastOptions={{
          classNames: {
            description: "text-slate-400",
          },
        }}
      />
    </AuthProvider>
  );
}
