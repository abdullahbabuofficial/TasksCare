import { Search, Filter, Plus, Menu } from "lucide-react";
import { Button } from "./ui/button";
import { NotificationDropdown } from "./NotificationDropdown";
import { ProfileDropdown } from "./ProfileDropdown";
import { BrandLogo } from "./BrandLogo";
import { cn } from "@/lib/utils";
import { openConsultantDesk } from "@/lib/consultantDesk";

interface TopBarProps {
  showSearch?: boolean;
  showFilter?: boolean;
  showCreate?: boolean;
  showMenu?: boolean;
  onSearchClick?: () => void;
  onFilterClick?: () => void;
  onCreateClick?: () => void;
  onMenuClick?: () => void;
  userName?: string;
  userEmail?: string;
  userRole?: string;
  userAvatar?: string;
  onLogout?: () => void;
  onNavigateToProfile?: () => void;
  onNavigateToSettings?: () => void;
  className?: string;
}

export function TopBar({
  showSearch = false,
  showFilter = false,
  showCreate = false,
  showMenu = false,
  onSearchClick,
  onFilterClick,
  onCreateClick,
  onMenuClick,
  userName = "User",
  userEmail = "",
  userRole,
  onLogout,
  onNavigateToProfile,
  onNavigateToSettings,
  userAvatar,
  className,
}: TopBarProps) {
  return (
    <header className={cn("sticky top-0 z-40 border-b bg-card/95 backdrop-blur", className)}>
      <div className="flex h-14 min-h-0 items-center justify-between gap-2">
        {/* Left: menu + mobile brand */}
        <div className="flex min-w-0 shrink-0 items-center gap-1">
          {showMenu && (
            <Button variant="ghost" size="icon" onClick={onMenuClick} className="size-11 md:size-9 md:hidden" aria-label="Open menu">
              <Menu className="size-[1.125rem]" aria-hidden="true" />
            </Button>
          )}
          {/* Brand visible only on mobile (desktop sidebar has it) */}
          <BrandLogo size="sm" className="md:hidden" loading="eager" />
        </div>

        {/* Right: actions */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {showSearch && (
            <Button variant="ghost" size="icon" onClick={onSearchClick} className="size-11 md:size-9" aria-label="Search">
              <Search className="size-[1.125rem]" aria-hidden="true" />
            </Button>
          )}
          {showFilter && (
            <Button variant="ghost" size="icon" onClick={onFilterClick} className="size-11 md:size-9" aria-label="Filter">
              <Filter className="size-[1.125rem]" aria-hidden="true" />
            </Button>
          )}
          {showCreate && (
            <Button size="sm" onClick={onCreateClick} className="gap-1.5 px-3 text-xs" aria-label="Create new">
              <Plus className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Create</span>
            </Button>
          )}
          <NotificationDropdown />
          <ProfileDropdown
            userName={userName}
            userEmail={userEmail}
            userRole={userRole ?? "user"}
            userAvatarUrl={userAvatar}
            onLogout={onLogout}
            onNavigateToProfile={onNavigateToProfile}
            onNavigateToSettings={onNavigateToSettings}
            onOpenConsultantDesk={() => { void openConsultantDesk(); }}
          />
        </div>
      </div>
    </header>
  );
}
