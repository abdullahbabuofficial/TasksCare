import { LogOut, Shield, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { UserRole } from "./BottomNav";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "./ui/sheet";
import { adminSections, agentSections, userSections } from "../lib/navSections";

interface MobileSidebarProps {
  role: UserRole;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onLogout?: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MobileSidebar({
  role,
  activeTab,
  onTabChange,
  onLogout,
  open,
  onOpenChange,
}: MobileSidebarProps) {
  const sections =
    role === "admin" ? adminSections : role === "agent" ? agentSections : userSections;

  const handleTabChange = (tab: string) => {
    onTabChange(tab);
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="flex w-64 flex-col p-0">
        <SheetHeader className="flex h-16 shrink-0 flex-row items-center border-b p-0 px-4">
          <div className="flex items-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-primary-dark text-primary-foreground">
              <Shield className="size-5" />
            </div>
            <div>
              <SheetTitle className="text-base leading-tight">TasksCare</SheetTitle>
              <p className="text-xs text-muted-foreground capitalize">{role}</p>
            </div>
          </div>
        </SheetHeader>

        <nav className="flex-1 overflow-y-auto space-y-6 px-3 py-4">
          {sections.map((section, idx) => (
            <div key={idx}>
              {section.title && (
                <p className="px-3 text-xs font-medium text-muted-foreground mb-2">
                  {section.title}
                </p>
              )}
              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;

                  return (
                    <button
                      key={item.id}
                      onClick={() => handleTabChange(item.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground"
                      )}
                    >
                      <Icon className="size-5" />
                      <span className="flex-1 text-left">{item.label}</span>
                      {item.badge && (
                        <span className="flex size-5 items-center justify-center rounded-full bg-destructive text-xs text-destructive-foreground">
                          {item.badge}
                        </span>
                      )}
                      {isActive && <ChevronRight className="size-4" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t p-3">
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 text-muted-foreground"
            onClick={onLogout}
          >
            <LogOut className="size-5" />
            Logout
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
