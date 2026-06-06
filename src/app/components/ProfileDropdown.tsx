import { User, Settings, LogOut, Headset } from "lucide-react";
import { UserAvatar } from "./UserAvatar";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Badge } from "./ui/badge";
import { roleLabel } from "@/lib/roles";

interface ProfileDropdownProps {
  userName: string;
  userEmail: string;
  userRole: string;
  userAvatarUrl?: string;
  onLogout?: () => void;
  onNavigateToProfile?: () => void;
  onNavigateToSettings?: () => void;
  onOpenConsultantDesk?: () => void;
}

export function ProfileDropdown({
  userName,
  userEmail,
  userRole,
  userAvatarUrl,
  onLogout,
  onNavigateToProfile,
  onNavigateToSettings,
  onOpenConsultantDesk,
}: ProfileDropdownProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="relative h-10 w-10 rounded-full p-0">
          <UserAvatar name={userName} avatarUrl={userAvatarUrl} className="size-10" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-[min(100vw-2rem,17rem)] overflow-hidden rounded-xl border-border/60 p-0 shadow-lg"
        align="end"
      >
        <div className="border-b border-border/60 bg-muted/35 px-3 py-3.5">
          <div className="flex gap-3">
            <UserAvatar
              name={userName}
              avatarUrl={userAvatarUrl}
              className="size-11 shrink-0 ring-2 ring-background"
              fallbackClassName="text-sm"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold leading-snug">{userName}</p>
              <p className="mt-0.5 truncate text-xs leading-snug text-muted-foreground" title={userEmail}>
                {userEmail}
              </p>
              <div className="mt-2.5">
                <Badge variant="secondary" className="h-5 px-2 text-[10px] font-semibold">
                  {roleLabel(userRole)}
                </Badge>
              </div>
            </div>
          </div>
        </div>

        <div className="p-1.5">
          <DropdownMenuItem className="rounded-lg" onClick={onNavigateToProfile}>
            <User className="mr-2 size-4 opacity-80" />
            Profile
          </DropdownMenuItem>

          <DropdownMenuItem className="rounded-lg" onClick={onNavigateToSettings}>
            <Settings className="mr-2 size-4 opacity-80" />
            Settings
          </DropdownMenuItem>

          {onOpenConsultantDesk && (userRole === "admin" || userRole === "consultant") && (
            <DropdownMenuItem className="rounded-lg" onClick={onOpenConsultantDesk}>
              <Headset className="mr-2 size-4 opacity-80" />
              Open Consultant Desk
            </DropdownMenuItem>
          )}
        </div>

        <DropdownMenuSeparator className="my-0" />

        <div className="p-1.5">
          <DropdownMenuItem
            onClick={onLogout}
            className="rounded-lg text-destructive focus:bg-destructive/10 focus:text-destructive"
          >
            <LogOut className="mr-2 size-4" />
            Log out
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
