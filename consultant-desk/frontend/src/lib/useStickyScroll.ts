import { useCallback, useEffect, useRef, useState, type RefCallback } from "react";

/**
 * Keeps a scroll container pinned to the bottom only while the user is
 * already near the bottom. If the user scrolls up to read older
 * messages, new arrivals or viewport resizes (e.g. mobile virtual keyboard)
 * do NOT yank them back down. Returns:
 *   - ref callback to attach to the scroll container
 *   - stick() to call after committing new content (e.g. in an effect
 *     that depends on the message count)
 *   - isAtBottom() helper
 */
export function useStickyScroll<T extends HTMLElement>(threshold = 64): {
  ref: RefCallback<T>;
  stick: () => void;
  isAtBottom: () => boolean;
} {
  const elRef = useRef<T | null>(null);
  const [node, setNode] = useState<T | null>(null);
  const wasAtBottom = useRef(true);
  const observerRef = useRef<ResizeObserver | null>(null);
  const observedChildRef = useRef<Element | null>(null);

  const ref = useCallback<RefCallback<T>>((el) => {
    elRef.current = el;
    setNode(el);
    if (el) {
      wasAtBottom.current = true;
    }
  }, []);

  const isAtBottom = useCallback(() => {
    const el = elRef.current;
    if (!el) return true;
    return el.scrollHeight - (el.scrollTop + el.clientHeight) <= threshold;
  }, [threshold]);

  useEffect(() => {
    if (!node) return;
    let lastClientHeight = node.clientHeight;

    const pinIfSticky = () => {
      if (wasAtBottom.current) {
        node.scrollTop = node.scrollHeight;
      }
      lastClientHeight = node.clientHeight;
    };

    const onScroll = () => {
      // Ignore transient scroll events emitted while the container height itself is
      // resizing (e.g. mobile virtual keyboard opening/closing) so we don't drop stickiness.
      if (node.clientHeight !== lastClientHeight) {
        return;
      }
      wasAtBottom.current = isAtBottom();
    };

    node.addEventListener("scroll", onScroll, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        pinIfSticky();
      });
      ro.observe(node);
      if (node.firstElementChild) {
        ro.observe(node.firstElementChild);
        observedChildRef.current = node.firstElementChild;
      }
      observerRef.current = ro;
    }

    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    const onVisualViewportResize = () => {
      pinIfSticky();
    };
    vv?.addEventListener("resize", onVisualViewportResize);

    // Pin initially when the scroll container mounts (e.g. right after loading completes).
    pinIfSticky();

    return () => {
      node.removeEventListener("scroll", onScroll);
      vv?.removeEventListener("resize", onVisualViewportResize);
      ro?.disconnect();
      observerRef.current = null;
      observedChildRef.current = null;
    };
  }, [node, isAtBottom]);

  const stick = useCallback(() => {
    const el = elRef.current;
    if (!el) return;
    if (observerRef.current && el.firstElementChild !== observedChildRef.current) {
      if (observedChildRef.current) {
        observerRef.current.unobserve(observedChildRef.current);
      }
      if (el.firstElementChild) {
        observerRef.current.observe(el.firstElementChild);
      }
      observedChildRef.current = el.firstElementChild;
    }
    if (wasAtBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  return { ref, stick, isAtBottom };
}
