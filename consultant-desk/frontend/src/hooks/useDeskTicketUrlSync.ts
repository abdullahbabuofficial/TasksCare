import { useCallback, useEffect, useRef, useState } from "react";

const TICKET_PARAM = "ticket";
const DESK_FROM_INBOX_KEY = "__deskFromInbox";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readTicketFromUrl(): string | null {
  const id = new URLSearchParams(window.location.search).get(TICKET_PARAM)?.trim();
  if (!id || !UUID_RE.test(id)) return null;
  return id;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function writeTicketToUrl(
  ticketId: string | null,
  mode: "push" | "replace",
  extraState?: Record<string, unknown>,
) {
  const url = new URL(window.location.href);
  if (ticketId) url.searchParams.set(TICKET_PARAM, ticketId);
  else url.searchParams.delete(TICKET_PARAM);
  const next = `${url.pathname}${url.search}${url.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next === current) return;

  const baseState = isObjectRecord(window.history.state) ? window.history.state : {};
  const nextState = extraState ? { ...baseState, ...extraState } : window.history.state;

  if (mode === "push") {
    window.history.pushState(nextState, "", next);
  } else {
    window.history.replaceState(nextState, "", next);
  }
}

/**
 * Keeps the open support ticket in sync with `?ticket=<uuid>` for bookmarks and handoffs.
 * Pushes history entries when navigating to a ticket so native mobile hardware/swipe Back
 * returns to the Inbox instead of exiting the app; uses replaceState for same-ticket updates
 * and initial URL normalization.
 */
export function useDeskTicketUrlSync() {
  const [ticketId, setTicketIdState] = useState<string | null>(() => readTicketFromUrl());
  const ticketIdRef = useRef<string | null>(ticketId);
  ticketIdRef.current = ticketId;

  // Normalize invalid `?ticket=` query parameters on initial load without polluting history.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has(TICKET_PARAM) && readTicketFromUrl() === null) {
      writeTicketToUrl(null, "replace");
    }
  }, []);

  useEffect(() => {
    const onPop = () => {
      const next = readTicketFromUrl();
      ticketIdRef.current = next;
      setTicketIdState(next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const setTicketId = useCallback((id: string | null) => {
    const prev = ticketIdRef.current;
    ticketIdRef.current = id;
    setTicketIdState(id);

    if (id === prev) {
      writeTicketToUrl(id, "replace");
      return;
    }

    if (id !== null) {
      writeTicketToUrl(
        id,
        "push",
        prev === null ? { [DESK_FROM_INBOX_KEY]: true } : { [DESK_FROM_INBOX_KEY]: false },
      );
      return;
    }

    // Returning to Inbox via UI Back button: pop cleanly if we pushed from Inbox,
    // otherwise replaceState (e.g. user landed directly on a deep-linked `?ticket=` URL).
    if (isObjectRecord(window.history.state) && window.history.state[DESK_FROM_INBOX_KEY] === true) {
      window.history.back();
    } else {
      writeTicketToUrl(null, "replace");
    }
  }, []);

  return [ticketId, setTicketId] as const;
}
