import { useState, type FormEvent } from "react";
import { Headphones, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "./AuthProvider";

export function LoginPage() {
  const { signInWithPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Email and password are required.");
      return;
    }
    setSubmitting(true);
    try {
      await signInWithPassword(email.trim(), password);
      toast.success("Signed in.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign-in failed";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 px-4">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 mb-6 justify-center">
          <div className="bg-indigo-500/20 ring-1 ring-indigo-400/40 rounded-xl p-2">
            <Headphones className="w-7 h-7 text-indigo-300" />
          </div>
          <div>
            <div className="text-xs uppercase tracking-widest text-indigo-300">TasksCare</div>
            <div className="text-lg font-semibold text-slate-100">Consultant Desk</div>
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="bg-slate-900/70 backdrop-blur-sm border border-slate-800 rounded-2xl p-6 shadow-2xl"
        >
          <h1 className="text-xl font-semibold text-slate-100 mb-1">Sign in</h1>
          <p className="text-sm text-slate-400 mb-5">
            Use your TasksCare consultant credentials. Workers and agents sign in to the main app.
          </p>

          <label className="block text-sm text-slate-300 mb-1">Email</label>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 hover:border-slate-600 focus:border-indigo-500 rounded-lg px-3 py-2.5 text-slate-100 shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 mb-4"
            placeholder="you@taskscare.com"
          />

          <label className="block text-sm text-slate-300 mb-1">Password</label>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 hover:border-slate-600 focus:border-indigo-500 rounded-lg px-3 py-2.5 text-slate-100 shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 mb-5"
            placeholder="••••••••"
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium rounded-lg py-2.5 transition flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Signing in…
              </>
            ) : (
              "Sign in"
            )}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500 mt-6">
          Access is limited to accounts with the <code>consultant</code> role.
        </p>
      </div>
    </div>
  );
}
