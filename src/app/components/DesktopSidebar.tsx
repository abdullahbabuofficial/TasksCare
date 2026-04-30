import { LogOut, Shield, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { UserRole } from "./BottomNav";
import { adminSections, agentSections, userSections } from "../lib/navSections";

interface DesktopSidebarProps {
  role: UserRole;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onLogout?: () => void;
}

export function DesktopSidebar({ role, activeTab, onTabChange, onLogout }: DesktopSidebarProps) {
  const sections =
    role === "admin" ? adminSections : role === "agent" ? agentSections : userSections;

  return (
    <aside className="hidden md:flex md:w-56 lg:w-64 flex-col border-r bg-card">
      <div className="flex h-14 shrink-0 items-center border-b px-4">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-primary-dark text-primary-foreground">
            <Shield className="size-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold leading-tight">TasksCare</h1>
            <p className="text-[10px] text-muted-foreground capitalize">{role}</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto space-y-5 px-3 py-3">
        {sections.map((section, idx) => (
          <div key={idx}>
            {section.title && (
              <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                {section.title}
              </p>
            )}
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;

                return (
                  <button
                    key={item.id}
                    onClick={() => onTabChange(item.id)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="flex-1 truncate text-left text-[13px]">{item.label}</span>
                    {item.badge && (
                      <span className="flex size-4.5 items-center justify-center rounded-full bg-destructive text-[10px] text-destructive-foreground">
                        {item.badge}
                      </span>
                    )}
                    {isActive && <ChevronRight className="size-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t p-2.5">
        <Button
          variant="ghost"
          className="w-full justify-start gap-2.5 text-sm text-muted-foreground"
          onClick={onLogout}
        >
          <LogOut className="size-4" />
          Sign Out
        </Button>
      </div>
    </aside>
  );
}
