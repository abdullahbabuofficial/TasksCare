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
        "sticky top-0 z-40 border-b border-border/80 bg-card/95 pt-[env(safe-area-inset-top,0px)] pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] sm:pl-[max(1rem,env(safe-area-inset-left,0px))] sm:pr-[max(1rem,env(safe-area-inset-right,0px))] backdrop-blur supports-[backdrop-filter]:bg-card/92",
        className,
      )}
    >
      <div className="mx-auto flex h-16 min-h-0 w-full max-w-6xl items-center justify-between gap-1 sm:gap-2">
        {/* Left: menu + mobile brand */}
        <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-2">
          {showMenu && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onMenuClick}
              className="-ml-2.5 size-10 rounded-xl md:hidden md:size-9 [@media(pointer:coarse)]:size-11"
              aria-label="Open menu"
            >
              <Menu className="size-[18px]" aria-hidden="true" />
            </Button>
          )}
          {/* Brand visible only on mobile (desktop sidebar has it) */}
          {onLogoClick ? (
            <button
              type="button"
              onClick={onLogoClick}
              aria-label="TasksCare home"
              className="flex min-h-11 min-w-0 items-center rounded-lg px-0.5 transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:hidden"
            >
              <BrandLogo
                size="sm"
                imageClassName="size-6 sm:size-7"
                wordmarkClassName="text-[15px] sm:text-[17px]"
                loading="eager"
              />
            </button>
          ) : (
            <BrandLogo
              size="sm"
              imageClassName="size-6 sm:size-7"
              wordmarkClassName="text-[15px] sm:text-[17px]"
              className="md:hidden"
              loading="eager"
            />
          )}
        </div>

        {/* Right: actions */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {showSearch && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onSearchClick}
              className="size-10 rounded-xl md:size-9 [@media(pointer:coarse)]:size-11"
              aria-label="Search"
            >
              <Search className="size-[18px]" aria-hidden="true" />
            </Button>
          )}
          {showFilter && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onFilterClick}
              className="size-10 rounded-xl md:size-9 [@media(pointer:coarse)]:size-11"
              aria-label="Filter"
            >
              <Filter className="size-[18px]" aria-hidden="true" />
            </Button>
          )}
          {showCreate && (
            <Button
              type="button"
              size="sm"
              onClick={onCreateClick}
              className="size-10 gap-1.5 rounded-xl p-0 text-xs sm:h-9 sm:w-auto sm:px-3 [@media(pointer:coarse)]:size-11 sm:[@media(pointer:coarse)]:h-11 sm:[@media(pointer:coarse)]:w-auto"
              aria-label="Create Task"
            >
              <Plus className="size-4 sm:size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Create</span>
            </Button>
          )}
          <ThemeToggleButton className="hidden rounded-xl md:inline-flex md:size-9 [@media(pointer:coarse)]:size-11 [&_svg]:size-[18px]" />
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
