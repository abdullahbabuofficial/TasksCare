import { useEffect } from "react";
import type { AuthStep } from "@/app/contexts/AppContext";
import type { UserRole } from "@/app/components/BottomNav";
import { buildFullPath, resolveSpaRouteMeta } from "./spaRouteMeta";
import { isAdminSubdomain } from "./siteUrl";

let metaDescriptionEl: HTMLMetaElement | null = null;

const explicitAuthPaths = new Set([
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/verify",
  "/choose-role",
  "/onboarding",
  "/auth/login",
  "/auth/register",
  "/auth/otp",
  "/auth/role-select",
  "/auth/kyc",
]);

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
 * Uses public auth paths and role-scoped app paths without exposing IDs or tokens.
 */
export function useSpaRoute(authStep: AuthStep, role: UserRole, activeTab: string) {
  useEffect(() => {
    const { title, path, description } = resolveSpaRouteMeta(authStep, role, activeTab);
    document.title = title;
    setMetaDescription(description);

    const fullPath = buildFullPath(path);
    const { pathname, search, hash } = window.location;
    const normalizedPath = pathname.replace(/\/+$/, "") || "/";
    const isWaitingForAuthRouteSync =
      (authStep === "splash" || authStep === "login") && explicitAuthPaths.has(normalizedPath);
    const isAdminDeepLinkLogin =
      (authStep === "splash" || authStep === "login") &&
      isAdminSubdomain() &&
      normalizedPath !== "/" &&
      normalizedPath !== "/sign-in" &&
      !normalizedPath.startsWith("/auth");
    const isWaitingForAppRouteSync = authStep === "app";
    if (!isWaitingForAuthRouteSync && !isAdminDeepLinkLogin && !isWaitingForAppRouteSync && pathname !== fullPath) {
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
