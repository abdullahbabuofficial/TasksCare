import { useState, type FormEvent } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "./AuthProvider";
import { BrandLogo } from "../components/BrandLogo";

export function LoginPage() {
  const { signInWithPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            <BrandLogo size="lg" />
            <span className="inline-flex items-center rounded-full border border-blue-400/25 bg-blue-500/10 px-3 py-1 text-xs font-medium tracking-wide text-blue-200">
              Consultant Desk
            </span>
          </div>

          <form
            onSubmit={onSubmit}
            noValidate
            className="bg-[#0f1729]/95 backdrop-blur-sm border border-[#1c2541] rounded-2xl p-6 sm:p-7 shadow-2xl"
          >
            <h1 className="font-display text-xl font-semibold tracking-tight text-slate-100 mb-1">
              Sign in
            </h1>
            <p className="text-sm text-slate-400 mb-5 leading-relaxed">
              Use your TasksCare consultant credentials. Workers and agents sign in to the main
              app.
            </p>

            {error && (
              <div
                id="login-error"
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-200"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <label htmlFor="login-email" className="block text-sm font-medium text-slate-300 mb-1.5">
              Email
            </label>
            <div className="relative mb-4">
              <Mail
                className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                disabled={submitting}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                aria-invalid={error ? "true" : undefined}
                aria-describedby={error ? "login-error" : undefined}
                className="w-full h-11 rounded-xl bg-[#0a0e1a] border border-[#2d3b5e] hover:border-[#475569] focus:border-blue-500 pl-10 pr-3.5 py-2 text-base lg:text-sm [@media(pointer:coarse)]:text-base text-slate-100 placeholder:text-slate-400 shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500/35"
                placeholder="you@taskscare.com"
              />
            </div>

            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-slate-300 mb-1.5"
            >
              Password
            </label>
            <div className="relative mb-5">
              <Lock
                className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                disabled={submitting}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                aria-invalid={error ? "true" : undefined}
                aria-describedby={error ? "login-error" : undefined}
                className="w-full h-11 rounded-xl bg-[#0a0e1a] border border-[#2d3b5e] hover:border-[#475569] focus:border-blue-500 pl-10 pr-11 py-2 text-base lg:text-sm [@media(pointer:coarse)]:text-base text-slate-100 placeholder:text-slate-400 shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500/35"
                placeholder="••••••••"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-10 min-h-10 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#1a2440]/80 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-11 bg-[#0057d9] hover:bg-[#1a6ef0] disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium rounded-xl py-2.5 transition-colors flex items-center justify-center gap-2 shadow-lg shadow-blue-950/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f1729]"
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
