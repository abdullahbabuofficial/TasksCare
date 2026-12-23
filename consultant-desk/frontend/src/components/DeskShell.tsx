import { LogOut } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { Avatar } from "./Avatar";
import { BrandLogo } from "./BrandLogo";

export function DeskShell({ children }: { children: React.ReactNode }) {
  const { profile, signOut } = useAuth();

  return (
    <div className="h-dvh overflow-hidden bg-slate-950 text-slate-100 flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-[max(0.5rem,env(safe-area-inset-top,0px))] focus:left-[max(0.5rem,env(safe-area-inset-left,0px))] focus:z-50 focus:rounded-md focus:bg-indigo-600 focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
      >
        Skip to main content
      </a>

      <header className="shrink-0 border-b border-slate-800 bg-slate-950/90 backdrop-blur z-40 pt-[env(safe-area-inset-top,0px)] pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))]">
        <div className="h-12 sm:h-14 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo size="sm" />
            <div className="hidden sm:block leading-tight min-w-0">
              <div className="text-sm font-semibold text-slate-100 truncate">
                Consultant Desk
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-right">
              <div>
                <div className="text-sm text-slate-200 leading-tight">
                  {profile?.full_name ?? profile?.email ?? "Consultant"}
                </div>
                <div className="text-[11px] text-slate-400 leading-tight">{profile?.email}</div>
              </div>
            </div>
            <Avatar
              name={profile?.full_name}
              email={profile?.email}
              src={profile?.avatar_url}
              size={32}
            />
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center justify-center gap-1.5 min-h-11 [@media(pointer:fine)]:min-h-9 rounded-md px-3 sm:px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 min-h-0 flex overflow-hidden focus:outline-none"
      >
        {children}
      </main>
    </div>
  );
}
