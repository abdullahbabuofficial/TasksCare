import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase";
import { getMyProfile } from "@/api/profiles";
import type { ProfileLite } from "@/types/support";

interface AuthContextValue {
  session: Session | null;
  profile: ProfileLite | null;
  loading: boolean;
  profileLoaded: boolean;
  profileError: string | null;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileLite | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const profileReqGenRef = useRef(0);

  const reloadProfile = useCallback(async () => {
    if (!mountedRef.current) return;
    const reqGen = ++profileReqGenRef.current;
    setProfileError(null);
    try {
      const p = await getMyProfile();
      if (!mountedRef.current || reqGen !== profileReqGenRef.current) return;
      setProfile(p);
      setProfileError(null);
      setProfileLoaded(true);
    } catch (err) {
      console.error("[auth] reloadProfile failed", err);
      if (!mountedRef.current || reqGen !== profileReqGenRef.current) return;
      setProfile(null);
      setProfileError(
        err instanceof Error ? err.message : "Unable to load your profile.",
      );
      setProfileLoaded(true);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const sb = getSupabase();
    let cancelled = false;

    sb.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.error("[auth] getSession failed", error);
          setSession(null);
          setProfile(null);
          setProfileError(error.message);
          setProfileLoaded(true);
          return;
        }
        setSession(data.session ?? null);
        if (data.session) {
          await reloadProfile();
        } else {
          profileReqGenRef.current += 1;
          setProfile(null);
          setProfileError(null);
          setProfileLoaded(false);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("[auth] getSession threw", err);
        setSession(null);
        setProfile(null);
        setProfileError(
          err instanceof Error ? err.message : "Failed to initialize session.",
        );
        setProfileLoaded(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const { data: sub } = sb.auth.onAuthStateChange(async (_event, sess) => {
      if (cancelled) return;
      setSession(sess);
      if (sess) {
        setProfileLoaded(false);
        setProfileError(null);
        await reloadProfile();
        if (cancelled) return;
      } else {
        profileReqGenRef.current += 1;
        setProfile(null);
        setProfileError(null);
        setProfileLoaded(false);
      }
    });

    return () => {
      cancelled = true;
      mountedRef.current = false;
      sub.subscription.unsubscribe();
    };
  }, [reloadProfile]);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const sb = getSupabase();
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    try {
      await sb.auth.signOut();
    } finally {
      if (mountedRef.current) {
        profileReqGenRef.current += 1;
        setProfile(null);
        setSession(null);
        setProfileError(null);
        setProfileLoaded(false);
      }
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      loading,
      profileLoaded,
      profileError,
      signInWithPassword,
      signOut,
      refreshProfile: reloadProfile,
    }),
    [
      session,
      profile,
      loading,
      profileLoaded,
      profileError,
      signInWithPassword,
      signOut,
      reloadProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
