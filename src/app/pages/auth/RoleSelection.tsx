import { User, Briefcase, ArrowRight } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { motion } from "motion/react";

interface RoleSelectionProps {
  onSelectRole?: (role: "user" | "agent") => void;
}

export function RoleSelection({ onSelectRole }: RoleSelectionProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/10 via-background to-secondary/10 p-4">
      <div className="w-full max-w-4xl">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-semibold">Choose Your Role</h1>
          <p className="mt-2 text-muted-foreground">
            Select how you want to use EarnTask Pro
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <Card className="group cursor-pointer overflow-hidden transition-all hover:shadow-xl">
              <div className="bg-gradient-to-br from-primary/10 to-primary/5 p-8">
                <div className="mx-auto mb-4 flex size-20 items-center justify-center rounded-2xl bg-primary/10 transition-all group-hover:bg-primary group-hover:text-white">
                  <User className="size-10" />
                </div>
                <h2 className="text-center text-2xl font-semibold">I'm a User</h2>
                <p className="mt-3 text-center text-sm text-muted-foreground">
                  Complete tasks, earn money, and refer friends
                </p>
              </div>

              <div className="space-y-3 p-6">
                <div className="flex items-center gap-3 text-sm">
                  <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10">
                    <div className="size-2 rounded-full bg-success" />
                  </div>
                  <span className="text-muted-foreground">Complete tasks and earn</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10">
                    <div className="size-2 rounded-full bg-success" />
                  </div>
                  <span className="text-muted-foreground">Refer friends and get commission</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10">
                    <div className="size-2 rounded-full bg-success" />
                  </div>
                  <span className="text-muted-foreground">Withdraw your earnings</span>
                </div>
              </div>

              <div className="p-6 pt-0">
                <Button
                  className="w-full gap-2"
                  size="lg"
                  onClick={() => onSelectRole?.("user")}
                >
                  Continue as User
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </Card>
          </motion.div>

          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <Card className="group cursor-pointer overflow-hidden transition-all hover:shadow-xl">
              <div className="bg-gradient-to-br from-secondary/10 to-secondary/5 p-8">
                <div className="mx-auto mb-4 flex size-20 items-center justify-center rounded-2xl bg-secondary/10 transition-all group-hover:bg-secondary group-hover:text-white">
                  <Briefcase className="size-10" />
                </div>
                <h2 className="text-center text-2xl font-semibold">I'm an Agent</h2>
                <p className="mt-3 text-center text-sm text-muted-foreground">
                  Create tasks, grow your business, and manage campaigns
                </p>
              </div>

              <div className="space-y-3 p-6">
                <div className="flex items-center gap-3 text-sm">
                  <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10">
                    <div className="size-2 rounded-full bg-success" />
                  </div>
                  <span className="text-muted-foreground">Create unlimited tasks</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10">
                    <div className="size-2 rounded-full bg-success" />
                  </div>
                  <span className="text-muted-foreground">Access task analytics</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10">
                    <div className="size-2 rounded-full bg-success" />
                  </div>
                  <span className="text-muted-foreground">Review submissions</span>
                </div>
              </div>

              <div className="p-6 pt-0">
                <Button
                  className="w-full gap-2"
                  size="lg"
                  variant="outline"
                  onClick={() => onSelectRole?.("agent")}
                >
                  Continue as Agent
                  <ArrowRight className="size-4" />
                </Button>
                <p className="mt-3 text-center text-xs text-muted-foreground">
                  Requires admin approval
                </p>
              </div>
            </Card>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
