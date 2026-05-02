import { useCallback, useEffect, useRef, type MutableRefObject } from "react";

/**
 * Keeps a scroll container pinned to the bottom only while the user is
 * already near the bottom. If the user scrolls up to read older
 * messages, new arrivals do NOT yank them back down. Returns:
 *   - ref to attach to the scroll container
 *   - sticky() to call after committing new content (e.g. in an effect
 *     that depends on the message count)
 */
export function useStickyScroll<T extends HTMLElement>(threshold = 64): {
  ref: MutableRefObject<T | null>;
  stick: () => void;
  isAtBottom: () => boolean;
} {
  const ref = useRef<T | null>(null);
  const wasAtBottom = useRef(true);

  const isAtBottom = useCallback(() => {
    const el = ref.current;
    if (!el) return true;
    return el.scrollHeight - (el.scrollTop + el.clientHeight) <= threshold;
  }, [threshold]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      wasAtBottom.current = isAtBottom();
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [isAtBottom]);

  const stick = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (wasAtBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  return { ref, stick, isAtBottom };
}
