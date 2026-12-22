import { Search, Filter, Plus, Menu } from "lucide-react";
import { Button } from "./ui/button";
import { NotificationDropdown } from "./NotificationDropdown";
import { ProfileDropdown } from "./ProfileDropdown";
import { ThemeToggleButton } from "./ThemeToggleButton";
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
  onLogoClick?: () => void;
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
  onLogoClick,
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
    <header
      className={cn(
        "sticky top-0 z-40 border-b bg-card/95 pt-[env(safe-area-inset-top,0px)] backdrop-blur supports-[backdrop-filter]:bg-card/85",
        className,
      )}
    >
      <div className="flex h-14 min-h-0 items-center justify-between gap-2">
        {/* Left: menu + mobile brand */}
        <div className="flex min-w-0 shrink-0 items-center gap-2">
          {showMenu && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onMenuClick}
              className="size-11 md:size-10 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="size-5" aria-hidden="true" />
            </Button>
          )}
          {/* Brand visible only on mobile (desktop sidebar has it) */}
          {onLogoClick ? (
            <button
              type="button"
              onClick={onLogoClick}
              aria-label="TasksCare home"
              className="flex min-h-11 min-w-0 items-center rounded-md px-0.5 transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:hidden"
            >
              <BrandLogo size="sm" loading="eager" />
            </button>
          ) : (
            <BrandLogo size="sm" className="md:hidden" loading="eager" />
          )}
        </div>

        {/* Right: actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {showSearch && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onSearchClick}
              className="size-11 md:size-10"
              aria-label="Search"
            >
              <Search className="size-4.5" aria-hidden="true" />
            </Button>
          )}
          {showFilter && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onFilterClick}
              className="size-11 md:size-10"
              aria-label="Filter"
            >
              <Filter className="size-4.5" aria-hidden="true" />
            </Button>
          )}
          {showCreate && (
            <Button
              type="button"
              size="sm"
              onClick={onCreateClick}
              className="h-11 gap-1.5 px-3 text-xs md:h-9"
              aria-label="Create new"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Create</span>
            </Button>
          )}
          <ThemeToggleButton className="hidden md:inline-flex md:size-10" />
          <NotificationDropdown />
          <ProfileDropdown
            userName={userName}
            userEmail={userEmail}
            userRole={userRole ?? "user"}
            userAvatarUrl={userAvatar}
            onLogout={onLogout}
            onNavigateToProfile={onNavigateToProfile}
            onNavigateToSettings={onNavigateToSettings}
            onOpenConsultantDesk={() => {
              void openConsultantDesk();
            }}
          />
        </div>
      </div>
    </header>
  );
}
