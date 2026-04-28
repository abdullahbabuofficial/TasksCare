import { Search, Filter, Plus, Menu } from "lucide-react";
import { Button } from "./ui/button";
import { CurrencyToggle, Currency } from "./CurrencyToggle";
import { NotificationDropdown } from "./NotificationDropdown";
import { ProfileDropdown } from "./ProfileDropdown";
import { cn } from "@/lib/utils";

interface TopBarProps {
  showSearch?: boolean;
  showFilter?: boolean;
  showCurrencyToggle?: boolean;
  showCreate?: boolean;
  showMenu?: boolean;
  currency?: Currency;
  onCurrencyToggle?: () => void;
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
  showCurrencyToggle = false,
  showCreate = false,
  showMenu = false,
  currency,
  onCurrencyToggle,
  onSearchClick,
  onFilterClick,
  onCreateClick,
  onMenuClick,
  userName = "User",
  userEmail = "",
  userRole = "user",
  onLogout,
  onNavigateToProfile,
  onNavigateToSettings,
  userAvatar,
  className,
}: TopBarProps) {
  return (
    <header className={cn("sticky top-0 z-40 border-b bg-card/95 backdrop-blur", className)}>
      <div className="flex h-16 flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          {showMenu && (
            <Button variant="ghost" size="icon" onClick={onMenuClick} className="md:hidden" aria-label="Open menu">
              <Menu className="size-5" />
            </Button>
          )}
          {showSearch && (
            <Button variant="ghost" size="icon" onClick={onSearchClick} aria-label="Search">
              <Search className="size-5" />
            </Button>
          )}
          {showFilter && (
            <Button variant="ghost" size="icon" onClick={onFilterClick} aria-label="Filter">
              <Filter className="size-5" />
            </Button>
          )}
        </div>

        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          {showCurrencyToggle && currency && onCurrencyToggle && (
            <CurrencyToggle currency={currency} onToggle={onCurrencyToggle} />
          )}
          {showCreate && (
            <Button size="sm" onClick={onCreateClick} className="gap-2" aria-label="Create new">
              <Plus className="size-4" />
              <span className="hidden sm:inline">Create</span>
            </Button>
          )}
          <NotificationDropdown />
          <ProfileDropdown
            userName={userName}
            userEmail={userEmail}
            userRole={userRole}
            userAvatarUrl={userAvatar}
            onLogout={onLogout}
            onNavigateToProfile={onNavigateToProfile}
            onNavigateToSettings={onNavigateToSettings}
          />
        </div>
      </div>
    </header>
  );
}
