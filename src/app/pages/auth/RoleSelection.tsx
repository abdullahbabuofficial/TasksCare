import { useRef, useState } from "react";
import { User, Briefcase, ArrowRight, Loader2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { buttonVariants } from "../../components/ui/button";
import { BrandLogo } from "../../components/BrandLogo";
import { ThemeToggleButton } from "../../components/ThemeToggleButton";
import { cn } from "../../components/ui/utils";

interface RoleSelectionProps {
  onSelectRole?: (role: "user" | "agent") => void;
}

export function RoleSelection({ onSelectRole }: RoleSelectionProps) {
  const shouldReduceMotion = useReducedMotion();
  const [selectedRole, setSelectedRole] = useState<"user" | "agent" | null>(null);
  const selectingRef = useRef(false);

  const handleSelect = (role: "user" | "agent") => {
    if (selectingRef.current) return;
    selectingRef.current = true;
    setSelectedRole(role);
    onSelectRole?.(role);
  };

  const isLocked = selectedRole !== null;

  return (
    <div className="auth-screen flex-col items-stretch justify-start">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-[3px] focus:ring-ring/50"
      >
        Skip to main content
      </a>

      <header className="mx-auto flex w-full max-w-4xl shrink-0 items-center justify-between pb-3 sm:pb-6">
        <BrandLogo size="sm" />
        <ThemeToggleButton variant="outline" className="bg-card/80 backdrop-blur" />
      </header>

      <main id="main-content" tabIndex={-1} className="my-auto flex w-full justify-center focus:outline-none">
        <div className="w-full max-w-4xl">
        <div className="mb-5 text-center sm:mb-8">
          <h1 className="text-2xl font-semibold sm:text-3xl">Choose Your Role</h1>
          <p className="mt-1.5 text-sm text-muted-foreground sm:mt-2 sm:text-base">
            Select how you want to use TasksCare
          </p>
        </div>

        <div className="grid items-stretch gap-4 sm:grid-cols-2 sm:gap-6">
          <motion.div
            className="h-full min-w-0"
            whileHover={isLocked || shouldReduceMotion ? undefined : { scale: 1.02 }}
            whileTap={isLocked || shouldReduceMotion ? undefined : { scale: 0.98 }}
          >
            <button
              type="button"
              disabled={isLocked}
              aria-busy={selectedRole === "user" || undefined}
              onClick={() => handleSelect("user")}
              className={cn(
                "group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-xl border bg-card text-left text-card-foreground transition-all outline-none hover:border-primary/50 hover:shadow-xl focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:shadow-none",
                selectedRole === "user" && "border-primary ring-2 ring-primary/40",
              )}
            >
              <span className="block w-full bg-gradient-to-br from-primary/10 to-primary/5 p-4 sm:p-6">
                <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary transition-all group-hover:bg-primary group-hover:text-primary-foreground group-focus-visible:bg-primary group-focus-visible:text-primary-foreground sm:mb-4 sm:size-20">
                  <User className="size-7 sm:size-10" aria-hidden="true" />
                </span>
                <span className="block text-center text-xl font-semibold sm:text-2xl">
                  I'm a User
                </span>
                <span className="mt-2 block text-center text-sm text-muted-foreground sm:mt-3">
                  Complete tasks, earn money, and refer friends
                </span>
              </span>

              <span className="flex flex-1 flex-col gap-2.5 p-4 sm:gap-3 sm:p-6">
                <span className="flex items-center gap-3 text-sm">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                    aria-hidden="true"
                  >
                    <span className="size-2 rounded-full bg-success" />
                  </span>
                  <span className="text-muted-foreground">Complete tasks and earn</span>
                </span>
                <span className="flex items-center gap-3 text-sm">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                    aria-hidden="true"
                  >
                    <span className="size-2 rounded-full bg-success" />
                  </span>
                  <span className="text-muted-foreground">
                    Refer friends and get commission
                  </span>
                </span>
                <span className="flex items-center gap-3 text-sm">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                    aria-hidden="true"
                  >
                    <span className="size-2 rounded-full bg-success" />
                  </span>
                  <span className="text-muted-foreground">Withdraw your earnings</span>
                </span>
              </span>

              <span className="mt-auto flex w-full flex-col p-4 pt-0 sm:p-6 sm:pt-0">
                <span className="mb-2.5 block text-center text-xs text-muted-foreground">
                  Instant activation — start earning right away
                </span>
                <span
                  className={cn(
                    buttonVariants({ size: "lg" }),
                    "pointer-events-none h-11 w-full gap-2",
                  )}
                >
                  {selectedRole === "user" ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Continuing...
                    </>
                  ) : (
                    <>
                      Continue as User
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </>
                  )}
                </span>
              </span>
            </button>
          </motion.div>

          <motion.div
            className="h-full min-w-0"
            whileHover={isLocked || shouldReduceMotion ? undefined : { scale: 1.02 }}
            whileTap={isLocked || shouldReduceMotion ? undefined : { scale: 0.98 }}
          >
            <button
              type="button"
              disabled={isLocked}
              aria-busy={selectedRole === "agent" || undefined}
              onClick={() => handleSelect("agent")}
              className={cn(
                "group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-xl border bg-card text-left text-card-foreground transition-all outline-none hover:border-success/50 hover:shadow-xl focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:shadow-none",
                selectedRole === "agent" && "border-success ring-2 ring-success/40",
              )}
            >
              <span className="block w-full bg-gradient-to-br from-success/10 to-success/5 p-4 sm:p-6">
                <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-success/10 text-success-text transition-all group-hover:bg-success group-hover:text-success-foreground group-focus-visible:bg-success group-focus-visible:text-success-foreground sm:mb-4 sm:size-20">
                  <Briefcase className="size-7 sm:size-10" aria-hidden="true" />
                </span>
                <span className="block text-center text-xl font-semibold sm:text-2xl">
                  I'm an Agent
                </span>
                <span className="mt-2 block text-center text-sm text-muted-foreground sm:mt-3">
                  Create tasks, grow your business, and manage campaigns
                </span>
              </span>

              <span className="flex flex-1 flex-col gap-2.5 p-4 sm:gap-3 sm:p-6">
                <span className="flex items-center gap-3 text-sm">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                    aria-hidden="true"
                  >
                    <span className="size-2 rounded-full bg-success" />
                  </span>
                  <span className="text-muted-foreground">
                    Create escrow-funded campaigns
                  </span>
                </span>
                <span className="flex items-center gap-3 text-sm">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                    aria-hidden="true"
                  >
                    <span className="size-2 rounded-full bg-success" />
                  </span>
                  <span className="text-muted-foreground">Access task analytics</span>
                </span>
                <span className="flex items-center gap-3 text-sm">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                    aria-hidden="true"
                  >
                    <span className="size-2 rounded-full bg-success" />
                  </span>
                  <span className="text-muted-foreground">Review submissions</span>
                </span>
              </span>

              <span className="mt-auto flex w-full flex-col p-4 pt-0 sm:p-6 sm:pt-0">
                <span className="mb-2.5 block text-center text-xs text-muted-foreground">
                  Requires admin approval
                </span>
                <span
                  className={cn(
                    buttonVariants({ size: "lg", variant: "outline" }),
                    "pointer-events-none h-11 w-full gap-2",
                  )}
                >
                  {selectedRole === "agent" ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Continuing...
                    </>
                  ) : (
                    <>
                      Continue as Agent
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </>
                  )}
                </span>
              </span>
            </button>
          </motion.div>
        </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-4xl shrink-0 pt-5 text-center text-xs text-muted-foreground sm:pt-6">
        © {new Date().getFullYear()} TasksCare. All rights reserved.
      </footer>
    </div>
  );
}
