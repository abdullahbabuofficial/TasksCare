import { format, isSameDay, isToday, isYesterday } from "date-fns";
import type { SupportMessage } from "@/types/support";

/** Stable id used to identify locally-optimistic messages before the
 *  server confirms them. Compared loosely so we can replace them in
 *  place when the realtime payload arrives. */
export function makeOptimisticId(): string {
  return `opt-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
}

export function isOptimisticId(id: string): boolean {
  return id.startsWith("opt-");
}

/** Human-friendly day label for the date separators in chat threads. */
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "PP");
}

/** Insert a message into a list keeping (created_at ASC) ordering and
 *  de-duplicating on id. Replaces any optimistic placeholder that
 *  matches by author + body when the canonical row arrives. */
export function mergeMessage(
  list: SupportMessage[],
  incoming: SupportMessage,
): SupportMessage[] {
  if (list.some((m) => m.id === incoming.id)) {
    return list.map((m) => (m.id === incoming.id ? incoming : m));
  }
  const optimisticIdx = list.findIndex(
    (m) =>
      isOptimisticId(m.id) &&
      m.author_id === incoming.author_id &&
      m.author_role === incoming.author_role &&
      m.body.trim() === incoming.body.trim(),
  );
  if (optimisticIdx >= 0) {
    const next = list.slice();
    next[optimisticIdx] = incoming;
    return next;
  }
  const next = list.concat(incoming);
  next.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return next;
}

/** Group messages by day so the renderer can drop a date separator
 *  before each new day. */
export function groupByDay(messages: SupportMessage[]): {
  dayKey: string;
  messages: SupportMessage[];
}[] {
  const out: { dayKey: string; messages: SupportMessage[] }[] = [];
  for (const m of messages) {
    const last = out[out.length - 1];
    const d = new Date(m.created_at);
    if (last && isSameDay(new Date(last.messages[0].created_at), d)) {
      last.messages.push(m);
    } else {
      out.push({ dayKey: m.created_at, messages: [m] });
    }
  }
  return out;
}
