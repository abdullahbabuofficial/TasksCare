import { useRef, useState } from "react";
import { User, Briefcase, ArrowRight, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { buttonVariants } from "../../components/ui/button";
import { cn } from "../../components/ui/utils";

interface RoleSelectionProps {
  onSelectRole?: (role: "user" | "agent") => void;
}

export function RoleSelection({ onSelectRole }: RoleSelectionProps) {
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
    <main id="main-content" tabIndex={-1} className="auth-screen">
      <div className="w-full max-w-4xl">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-semibold">Choose Your Role</h1>
          <p className="mt-2 text-muted-foreground">
            Select how you want to use TasksCare
          </p>
        </div>

        <div className="grid items-stretch gap-6 md:grid-cols-2">
          <motion.div
            className="h-full min-w-0"
            whileHover={isLocked ? undefined : { scale: 1.02 }}
            whileTap={isLocked ? undefined : { scale: 0.98 }}
          >
            <button
              type="button"
              disabled={isLocked}
              aria-busy={selectedRole === "user" || undefined}
              onClick={() => handleSelect("user")}
              className={cn(
                "group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-xl border bg-card text-left text-card-foreground transition-all outline-none hover:shadow-xl focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:shadow-none",
                selectedRole === "user" && "border-primary ring-2 ring-primary/40",
              )}
            >
              <span className="block w-full bg-gradient-to-br from-primary/10 to-primary/5 p-5 sm:p-8">
                <span className="mx-auto mb-4 flex size-20 items-center justify-center rounded-2xl bg-primary/10 text-primary transition-all group-hover:bg-primary group-hover:text-primary-foreground group-focus-visible:bg-primary group-focus-visible:text-primary-foreground">
                  <User className="size-10" aria-hidden="true" />
                </span>
                <span className="block text-center text-2xl font-semibold">
                  I'm a User
                </span>
                <span className="mt-3 block text-center text-sm text-muted-foreground">
                  Complete tasks, earn money, and refer friends
                </span>
              </span>

              <span className="flex flex-1 flex-col gap-3 p-5 sm:p-6">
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

              <span className="mt-auto block w-full p-5 pt-0 sm:p-6 sm:pt-0">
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
            whileHover={isLocked ? undefined : { scale: 1.02 }}
            whileTap={isLocked ? undefined : { scale: 0.98 }}
          >
            <button
              type="button"
              disabled={isLocked}
              aria-busy={selectedRole === "agent" || undefined}
              onClick={() => handleSelect("agent")}
              className={cn(
                "group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-xl border bg-card text-left text-card-foreground transition-all outline-none hover:shadow-xl focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:shadow-none",
                selectedRole === "agent" && "border-secondary ring-2 ring-secondary/40",
              )}
            >
              <span className="block w-full bg-gradient-to-br from-secondary/10 to-secondary/5 p-5 sm:p-8">
                <span className="mx-auto mb-4 flex size-20 items-center justify-center rounded-2xl bg-secondary/10 text-secondary transition-all group-hover:bg-secondary group-hover:text-secondary-foreground group-focus-visible:bg-secondary group-focus-visible:text-secondary-foreground">
                  <Briefcase className="size-10" aria-hidden="true" />
                </span>
                <span className="block text-center text-2xl font-semibold">
                  I'm an Agent
                </span>
                <span className="mt-3 block text-center text-sm text-muted-foreground">
                  Create tasks, grow your business, and manage campaigns
                </span>
              </span>

              <span className="flex flex-1 flex-col gap-3 p-5 sm:p-6">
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

              <span className="mt-auto block w-full p-5 pt-0 sm:p-6 sm:pt-0">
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
                <span className="mt-3 block text-center text-xs text-muted-foreground">
                  Requires admin approval
                </span>
              </span>
            </button>
          </motion.div>
        </div>
      </div>
    </main>
  );
}
