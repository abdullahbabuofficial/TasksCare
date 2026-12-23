import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { BrandLogo } from "../../components/BrandLogo";
import { Button } from "../../components/ui/button";
import { prefersReducedMotion } from "@/lib/siteConfig";

interface SplashProps {
  onComplete?: () => void;
}

export function Splash({ onComplete }: SplashProps) {
  const [reducedMotion] = useState<boolean>(() => prefersReducedMotion());
  const onCompleteRef = useRef(onComplete);
  const hasCompletedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const finish = useCallback(() => {
    if (hasCompletedRef.current) return;
    hasCompletedRef.current = true;
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    onCompleteRef.current?.();
  }, []);

  useEffect(() => {
    const delayMs = reducedMotion ? 400 : 2500;
    timerRef.current = setTimeout(finish, delayMs);
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [finish, reducedMotion]);

  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-primary-dark via-primary to-success pt-[max(2.5rem,env(safe-area-inset-top,0px))] pb-[max(2.5rem,env(safe-area-inset-bottom,0px))] pl-[max(1.5rem,env(safe-area-inset-left,0px))] pr-[max(1.5rem,env(safe-area-inset-right,0px))] text-white dark:from-[#0f172a] dark:via-[#1e40af] dark:to-[#065f46] supports-[min-height:100dvh]:min-h-dvh"
    >
      <h1 className="sr-only">TasksCare</h1>
      <motion.div
        initial={reducedMotion ? false : { scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={reducedMotion ? { duration: 0 } : { duration: 0.5, ease: "easeOut" }}
        className="text-center"
      >
        <motion.div
          initial={reducedMotion ? false : { y: 16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.5, delay: 0.25 }}
          className="flex justify-center"
        >
          <BrandLogo size="xl" tone="on-dark" className="drop-shadow-lg" />
        </motion.div>
        <motion.p
          initial={reducedMotion ? false : { y: 16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.5, delay: 0.4 }}
          className="mt-3 text-base font-medium text-white"
        >
          Your trusted earning platform
        </motion.p>
        <motion.div
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.5, delay: 0.6 }}
          className="mt-8 flex justify-center gap-2"
          aria-hidden="true"
        >
          {[0, 0.2, 0.4].map((delay) =>
            reducedMotion ? (
              <div key={delay} className="size-2 rounded-full bg-white" />
            ) : (
              <motion.div
                key={delay}
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ duration: 1, repeat: Infinity, delay }}
                className="size-2 rounded-full bg-white"
              />
            ),
          )}
        </motion.div>
        <div className="mt-8">
          <Button
            type="button"
            variant="ghost"
            onClick={finish}
            className="min-h-11 rounded-full px-5 text-sm font-medium text-white hover:bg-white/15 hover:text-white focus-visible:ring-white/70 dark:hover:bg-white/15"
          >
            Skip
          </Button>
        </div>
      </motion.div>
    </main>
  );
}
