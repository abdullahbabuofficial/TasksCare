import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";

export function NotConsultant() {
  const { profile, signOut } = useAuth();
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center">
        <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-amber-500/15 ring-1 ring-amber-400/40 flex items-center justify-center">
          <ShieldAlert className="w-6 h-6 text-amber-300" />
        </div>
        <h1 className="text-lg font-semibold text-slate-100">Not a consultant account</h1>
        <p className="text-sm text-slate-400 mt-2">
          You signed in as <span className="text-slate-200">{profile?.email ?? "unknown"}</span>{" "}
          (role <code className="text-amber-300">{profile?.role ?? "—"}</code>). The Consultant
          Desk is only available to accounts with the <code>consultant</code> role.
        </p>
        <button
          onClick={() => void signOut()}
          className="mt-5 inline-flex items-center justify-center bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg px-4 py-2 text-sm"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
