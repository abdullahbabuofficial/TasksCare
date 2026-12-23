import { useState, type FormEvent } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "./AuthProvider";
import { BrandLogo } from "../components/BrandLogo";

export function LoginPage() {
  const { signInWithPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      const msg = "Email and password are required.";
      setError(msg);
      toast.error(msg);
      return;
    }
    setSubmitting(true);
    try {
      await signInWithPassword(email.trim(), password);
      toast.success("Signed in.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign-in failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]">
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
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center gap-2 text-center">
            <BrandLogo size="lg" />
            <div className="text-lg font-semibold text-slate-100">Consultant Desk</div>
          </div>

          <form
            onSubmit={onSubmit}
            noValidate
            className="bg-slate-900/70 backdrop-blur-sm border border-slate-800 rounded-2xl p-6 shadow-2xl"
          >
            <h1 className="text-xl font-semibold text-slate-100 mb-1">Sign in</h1>
            <p className="text-sm text-slate-400 mb-5">
              Use your TasksCare consultant credentials. Workers and agents sign in to the main
              app.
            </p>

            {error && (
              <div
                id="login-error"
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-200"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <label htmlFor="login-email" className="block text-sm text-slate-300 mb-1">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              aria-invalid={error ? "true" : undefined}
              aria-describedby={error ? "login-error" : undefined}
              className="w-full h-11 bg-slate-950 border border-slate-700 hover:border-slate-600 focus:border-indigo-500 rounded-lg px-3 py-2 text-base lg:text-sm [@media(pointer:coarse)]:text-base text-slate-100 placeholder:text-slate-400 shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 mb-4"
              placeholder="you@taskscare.com"
            />

            <label htmlFor="login-password" className="block text-sm text-slate-300 mb-1">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              aria-invalid={error ? "true" : undefined}
              aria-describedby={error ? "login-error" : undefined}
              className="w-full h-11 bg-slate-950 border border-slate-700 hover:border-slate-600 focus:border-indigo-500 rounded-lg px-3 py-2 text-base lg:text-sm [@media(pointer:coarse)]:text-base text-slate-100 placeholder:text-slate-400 shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 mb-5"
              placeholder="••••••••"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-11 bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium rounded-lg py-2.5 transition flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </button>
          </form>

          <p className="text-center text-xs text-slate-400 mt-6">
            Access is limited to consultant and admin accounts.
          </p>
        </div>
      </main>
    </div>
  );
}
