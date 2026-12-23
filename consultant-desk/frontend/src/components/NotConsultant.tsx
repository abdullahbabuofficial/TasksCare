import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";

export function NotConsultant() {
  const { profile, signOut } = useAuth();
  return (
    <div className="min-h-dvh bg-slate-950 pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-[max(0.5rem,env(safe-area-inset-top,0px))] focus:left-[max(0.5rem,env(safe-area-inset-left,0px))] focus:z-50 focus:rounded-md focus:bg-indigo-600 focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
      >
        Skip to main content
      </a>

      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-dvh flex items-center justify-center px-4 py-8 focus:outline-none"
      >
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center">
          <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-amber-500/15 ring-1 ring-amber-400/40 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6 text-amber-300" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-semibold text-slate-100">Not a consultant account</h1>
          <p className="text-sm text-slate-400 mt-2">
            You signed in as <span className="text-slate-200">{profile?.email ?? "unknown"}</span>{" "}
            (role <code className="text-amber-300">{profile?.role ?? "—"}</code>). The Consultant
            Desk is available to consultant and admin accounts.
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-5 min-h-11 inline-flex items-center justify-center bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg px-4 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            Sign out
          </button>
        </div>
      </main>
    </div>
  );
}
