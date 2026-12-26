import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { signInWithGoogle } from "@/lib/api/oauth";
import { toast } from "sonner";

/** Official Google "G" mark, inline so it works without external assets/CSP. */
function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 18 18" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2045c0-.638-.0573-1.2518-.1636-1.8409H9v3.4814h4.8436c-.2086 1.125-.8427 2.0782-1.7959 2.7164v2.2582h2.9082c1.7018-1.5668 2.6841-3.874 2.6841-6.6151z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.4673-.806 5.9564-2.1809l-2.9082-2.2582c-.8064.54-1.8368.8591-3.0482.8591-2.344 0-4.3282-1.5831-5.0359-3.7104H.9573v2.3318C2.4382 15.9832 5.4818 18 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.9641 10.71c-.18-.54-.2823-1.1168-.2823-1.71s.1023-1.17.2823-1.71V4.9582H.9573C.3477 6.1732 0 7.5477 0 9s.3477 2.8268.9573 4.0418L3.9641 10.71z"
      />
      <path
        fill="#EA4335"
        d="M9 3.5795c1.3214 0 2.5077.4541 3.4405 1.346l2.5813-2.5814C13.4632.8918 11.426 0 9 0 5.4818 0 2.4382 2.0168.9573 4.9582L3.9641 7.29C4.6718 5.1627 6.656 3.5795 9 3.5795z"
      />
    </svg>
  );
}

interface GoogleSignInButtonProps {
  /** Button label — e.g. "Continue with Google" or "Sign up with Google". */
  label?: string;
  disabled?: boolean;
  /** Place the visual divider above ("top") or below ("bottom") the Google button. */
  dividerPosition?: "top" | "bottom";
  /** Optional text shown inside the visual divider. */
  dividerLabel?: string;
  /** Optional hook invoked right before redirecting to Google OAuth (e.g. persist referral code). */
  onBeforeRedirect?: () => void;
}

/**
 * One-click Google sign-in / sign-up. Same button handles both — Supabase creates
 * the account on first Google login.
 */
export function GoogleSignInButton({
  label = "Continue with Google",
  disabled = false,
  dividerPosition = "top",
  dividerLabel,
  onBeforeRedirect,
}: GoogleSignInButtonProps) {
  const [isRedirecting, setIsRedirecting] = useState(false);
  const inFlightRef = useRef(false);

  // Reset redirecting state if the browser restores this page from bfcache
  // after the user navigates back from the Google consent screen.
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        inFlightRef.current = false;
        setIsRedirecting(false);
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  const handleClick = async () => {
    if (disabled || inFlightRef.current) return;
    inFlightRef.current = true;
    setIsRedirecting(true);
    try {
      onBeforeRedirect?.();
      const { error } = await signInWithGoogle();
      if (error) {
        inFlightRef.current = false;
        setIsRedirecting(false);
        toast.error(error || "Could not start Google sign-in. Please try again.");
      }
      // On success the browser navigates to Google, so no further UI is needed.
    } catch {
      inFlightRef.current = false;
      setIsRedirecting(false);
      toast.error("Could not start Google sign-in. Please try again.");
    }
  };

  const resolvedDividerLabel =
    dividerLabel ?? (dividerPosition === "bottom" ? "or continue with email" : "or");

  const divider = (
    <div className="flex items-center gap-3" aria-hidden="true">
      <span className="h-px flex-1 bg-border" />
      <span className="text-xs font-medium tracking-wide text-muted-foreground">
        {resolvedDividerLabel}
      </span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );

  const button = (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="h-11 w-full gap-3 text-sm font-semibold"
      loading={isRedirecting}
      disabled={disabled}
      onClick={handleClick}
    >
      {!isRedirecting && <GoogleIcon className="size-5" />}
      {isRedirecting ? "Redirecting…" : label}
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      {dividerPosition === "top" ? (
        <>
          {divider}
          {button}
        </>
      ) : (
        <>
          {button}
          {divider}
        </>
      )}
    </div>
  );
}
