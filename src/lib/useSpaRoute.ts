import { useEffect } from "react";
import type { AuthStep } from "@/app/contexts/AppContext";
import type { UserRole } from "@/app/components/BottomNav";
import { buildFullPath, resolveSpaRouteMeta } from "./spaRouteMeta";

let metaDescriptionEl: HTMLMetaElement | null = null;

function setMetaDescription(content: string) {
  if (typeof document === "undefined") return;
  if (!metaDescriptionEl) {
    metaDescriptionEl = document.querySelector('meta[name="description"]');
    if (!metaDescriptionEl) {
      metaDescriptionEl = document.createElement("meta");
      metaDescriptionEl.setAttribute("name", "description");
      document.head.appendChild(metaDescriptionEl);
    }
  }
  metaDescriptionEl.setAttribute("content", content);
}

/**
 * Keeps `document.title` and the visible URL path in sync with app state.
 * Uses friendly segments (e.g. `/home`, `/sign-in`) — no `/auth/splash` or `/app/user/...`.
 */
export function useSpaRoute(authStep: AuthStep, role: UserRole, activeTab: string) {
  useEffect(() => {
    const { title, path, description } = resolveSpaRouteMeta(authStep, role, activeTab);
    document.title = title;
    setMetaDescription(description);

    const fullPath = buildFullPath(path);
    const { pathname, search, hash } = window.location;
    if (pathname !== fullPath) {
      window.history.replaceState(window.history.state, "", `${fullPath}${search}${hash}`);
    }

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", `${window.location.origin}${fullPath}`);
  }, [authStep, role, activeTab]);
}
