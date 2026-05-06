import { useCallback, useEffect, useState } from "react";

const TICKET_PARAM = "ticket";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readTicketFromUrl(): string | null {
  const id = new URLSearchParams(window.location.search).get(TICKET_PARAM)?.trim();
  if (!id || !UUID_RE.test(id)) return null;
  return id;
}

function writeTicketToUrl(ticketId: string | null) {
  const url = new URL(window.location.href);
  if (ticketId) url.searchParams.set(TICKET_PARAM, ticketId);
  else url.searchParams.delete(TICKET_PARAM);
  const next = `${url.pathname}${url.search}${url.hash}`;
  if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
    window.history.replaceState(window.history.state, "", next);
  }
}

/**
 * Keeps the open support ticket in sync with `?ticket=<uuid>` for bookmarks and handoffs.
 * Uses replaceState so inbox filtering does not pollute history; back/forward still works via popstate.
 */
export function useDeskTicketUrlSync() {
  const [ticketId, setTicketIdState] = useState<string | null>(() => readTicketFromUrl());

  useEffect(() => {
    const onPop = () => setTicketIdState(readTicketFromUrl());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const setTicketId = useCallback((id: string | null) => {
    setTicketIdState(id);
    writeTicketToUrl(id);
  }, []);

  return [ticketId, setTicketId] as const;
}
