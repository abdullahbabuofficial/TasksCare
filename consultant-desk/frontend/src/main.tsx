import { createRoot } from "react-dom/client";
import App from "./App";
import { getSupabase } from "./lib/supabase";
import "./styles/index.css";

/**
 * Consume a cross-origin SSO session handoff, if present.
 *
 * An admin arriving from the main app lands with a URL fragment like:
 *   https://consultants.tasks.care/#sso=1&access_token=XXX&refresh_token=YYY
 *
 * We parse the fragment, immediately strip it from the address bar/history
 * (regardless of validity) so the tokens never linger, and—if both tokens are
 * present—hydrate the Supabase session before the app mounts.
 *
 * The router uses query params (?ticket=...) and preserves the hash, but since
 * we strip the fragment here before React mounts, there is no conflict.
 */
async function consumeSsoHandoff(): Promise<void> {
  const hash = window.location.hash;

  // Parse the fragment (drop the leading "#").
  const params = new URLSearchParams(hash.slice(1));
  const isSso = params.get("sso") === "1";
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");

  // Always strip the fragment so tokens don't linger in the URL/history,
  // even if the handoff is malformed or incomplete.
  if (isSso) {
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search,
    );
  }

  // Only attempt to set the session when this is an SSO handoff with both tokens.
  if (isSso && accessToken && refreshToken) {
    try {
      await getSupabase().auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
    } catch (err) {
      // Don't block the app on a failed handoff—fall through to normal auth.
      console.warn("SSO session handoff failed:", err);
    }
  }
}

// Bootstrap: consume any SSO handoff (and await it so AuthProvider's
// getSession() sees the hydrated session) before mounting the app.
void (async () => {
  await consumeSsoHandoff();

  const root = document.getElementById("root");
  if (!root) {
    throw new Error("Root element #root not found");
  }
  createRoot(root).render(<App />);
})();
