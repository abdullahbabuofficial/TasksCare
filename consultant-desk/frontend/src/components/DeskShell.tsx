import { Headphones, LogOut } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { Avatar } from "./Avatar";

export function DeskShell({ children }: { children: React.ReactNode }) {
  const { profile, signOut } = useAuth();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="h-14 px-4 sm:px-6 border-b border-slate-800 bg-slate-950/80 backdrop-blur sticky top-0 z-40 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-500/20 ring-1 ring-indigo-400/40 rounded-lg p-1.5">
            <Headphones className="w-4 h-4 text-indigo-300" />
          </div>
          <div className="leading-tight">
            <div className="text-[10px] uppercase tracking-widest text-indigo-300">TasksCare</div>
            <div className="text-sm font-semibold text-slate-100">Consultant Desk</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 text-right">
            <div>
              <div className="text-sm text-slate-200 leading-tight">
                {profile?.full_name ?? profile?.email ?? "Consultant"}
              </div>
              <div className="text-[11px] text-slate-500 leading-tight">{profile?.email}</div>
            </div>
          </div>
          <Avatar
            name={profile?.full_name}
            email={profile?.email}
            src={profile?.avatar_url}
            size={32}
          />
          <button
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Sign out"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </header>
      <main className="flex-1 min-h-0 flex">{children}</main>
    </div>
  );
}
