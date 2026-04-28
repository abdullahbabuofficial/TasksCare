import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { cn } from "@/lib/utils";

export interface UserAvatarProps {
  name: string;
  avatarUrl?: string;
  className?: string;
  fallbackClassName?: string;
  alt?: string;
}

export function UserAvatar({ name, avatarUrl, className, fallbackClassName, alt }: UserAvatarProps) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <Avatar className={cn(className)}>
      {avatarUrl ? (
        <AvatarImage src={avatarUrl} alt={alt ?? `${name} profile photo`} className="object-cover" />
      ) : null}
      <AvatarFallback className={cn("bg-primary font-semibold text-primary-foreground", fallbackClassName)}>
        {initial}
      </AvatarFallback>
    </Avatar>
  );
}
