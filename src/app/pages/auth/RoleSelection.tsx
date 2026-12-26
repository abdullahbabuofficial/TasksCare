import { useRef, useState } from "react";
import { User, Briefcase, ArrowRight, Loader2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "../../components/ui/button";
import { AuthCardShell } from "../../components/AuthCardShell";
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
    <AuthCardShell maxWidth="4xl" stepLabel="Step 2 of 3" cardSurface={false}>
      <div className="mb-5 text-center sm:mb-8">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Choose your role</h1>
        <p className="mt-1.5 text-sm text-muted-foreground sm:mt-2 sm:text-base">
          Select how you want to use TasksCare
        </p>
      </div>

      <div className="grid items-stretch gap-4 sm:grid-cols-2 sm:gap-6">
        <motion.article
          aria-labelledby="role-user-heading"
          whileHover={isLocked || shouldReduceMotion ? undefined : { y: -2 }}
          className={cn(
            "group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-sm transition-all hover:border-primary/50 hover:shadow-md",
            selectedRole === "user" && "border-primary ring-2 ring-primary/40",
            isLocked && selectedRole !== "user" && "opacity-70",
          )}
        >
          <div className="w-full bg-gradient-to-br from-primary/10 to-primary/5 p-5 sm:p-6">
            <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground sm:mb-4 sm:size-16">
              <User className="size-7 sm:size-8" aria-hidden="true" />
            </div>
            <h2 id="role-user-heading" className="text-center text-xl font-semibold sm:text-2xl">
              I&apos;m a User
            </h2>
            <p className="mt-2 text-center text-sm text-muted-foreground">
              Complete tasks, earn money, and refer friends
            </p>
          </div>

          <ul className="flex flex-1 flex-col gap-2.5 p-5 sm:gap-3 sm:p-6">
            <li className="flex items-center gap-3 text-sm">
              <span
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                aria-hidden="true"
              >
                <span className="size-2 rounded-full bg-success" />
              </span>
              <span className="text-muted-foreground">Complete tasks and earn</span>
            </li>
            <li className="flex items-center gap-3 text-sm">
              <span
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                aria-hidden="true"
              >
                <span className="size-2 rounded-full bg-success" />
              </span>
              <span className="text-muted-foreground">Refer friends and get commission</span>
            </li>
            <li className="flex items-center gap-3 text-sm">
              <span
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                aria-hidden="true"
              >
                <span className="size-2 rounded-full bg-success" />
              </span>
              <span className="text-muted-foreground">Withdraw your earnings</span>
            </li>
          </ul>

          <div className="mt-auto flex w-full flex-col p-5 pt-0 sm:p-6 sm:pt-0">
            <p className="mb-3 text-center text-xs text-muted-foreground">
              Instant activation — start earning right away
            </p>
            <Button
              type="button"
              size="lg"
              disabled={isLocked}
              aria-busy={selectedRole === "user" || undefined}
              onClick={() => handleSelect("user")}
              className="h-11 w-full gap-2 font-semibold"
            >
              {selectedRole === "user" ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Continuing…
                </>
              ) : (
                <>
                  Continue as User
                  <ArrowRight className="size-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </div>
        </motion.article>

        <motion.article
          aria-labelledby="role-agent-heading"
          whileHover={isLocked || shouldReduceMotion ? undefined : { y: -2 }}
          className={cn(
            "group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-sm transition-all hover:border-success/50 hover:shadow-md",
            selectedRole === "agent" && "border-success ring-2 ring-success/40",
            isLocked && selectedRole !== "agent" && "opacity-70",
          )}
        >
          <div className="w-full bg-gradient-to-br from-success/10 to-success/5 p-5 sm:p-6">
            <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-success/10 text-success-text transition-colors group-hover:bg-success group-hover:text-success-foreground sm:mb-4 sm:size-16">
              <Briefcase className="size-7 sm:size-8" aria-hidden="true" />
            </div>
            <h2 id="role-agent-heading" className="text-center text-xl font-semibold sm:text-2xl">
              I&apos;m an Agent
            </h2>
            <p className="mt-2 text-center text-sm text-muted-foreground">
              Create tasks, grow your business, and manage campaigns
            </p>
          </div>

          <ul className="flex flex-1 flex-col gap-2.5 p-5 sm:gap-3 sm:p-6">
            <li className="flex items-center gap-3 text-sm">
              <span
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                aria-hidden="true"
              >
                <span className="size-2 rounded-full bg-success" />
              </span>
              <span className="text-muted-foreground">Create escrow-funded campaigns</span>
            </li>
            <li className="flex items-center gap-3 text-sm">
              <span
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                aria-hidden="true"
              >
                <span className="size-2 rounded-full bg-success" />
              </span>
              <span className="text-muted-foreground">Access task analytics</span>
            </li>
            <li className="flex items-center gap-3 text-sm">
              <span
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10"
                aria-hidden="true"
              >
                <span className="size-2 rounded-full bg-success" />
              </span>
              <span className="text-muted-foreground">Review submissions</span>
            </li>
          </ul>

          <div className="mt-auto flex w-full flex-col p-5 pt-0 sm:p-6 sm:pt-0">
            <p className="mb-3 text-center text-xs leading-relaxed text-muted-foreground">
              Starts as a User account while your Agent upgrade request is reviewed by an admin.
            </p>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={isLocked}
              aria-busy={selectedRole === "agent" || undefined}
              onClick={() => handleSelect("agent")}
              className="h-11 w-full gap-2 font-semibold"
            >
              {selectedRole === "agent" ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Continuing…
                </>
              ) : (
                <>
                  Continue as Agent
                  <ArrowRight className="size-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </div>
        </motion.article>
      </div>
    </AuthCardShell>
  );
}
