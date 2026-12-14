"use client";

import Link from "next/link";
import { useSidebarStore } from "@/hooks/use-sidebar-store";
import { Menu, Bell } from "lucide-react";
import { AvatarDropdown, AvatarUser } from "./avatar-dropdown";
import { ThemeToggle } from "./theme-toggle";
import { HealerLogo } from "./healer-logo";

export interface TopbarProps {
  user?: AvatarUser | null;
}

export function Topbar({ user }: TopbarProps) {
  const { toggle, toggleMobile } = useSidebarStore();

  const handleMenuClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      toggleMobile();
    } else {
      toggle();
    }
  };

  const displayName = user?.name ? user.name.split(' ')[0] : 'Member';

  return (
    <header className="h-14 border-b border-border bg-card text-card-foreground flex items-center justify-between px-3 sm:px-4 shrink-0 transition-colors z-20">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          onClick={handleMenuClick}
          className="p-2 -ml-1 sm:-ml-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Mobile App Brand Indicator */}
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/"
            aria-label="Go to Healer landing page"
            className="flex md:hidden items-center shrink-0 rounded-lg hover:opacity-85 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <HealerLogo variant="full" size="xs" />
          </Link>

          <span className="hidden md:inline font-medium text-foreground truncate">
            Welcome back, {user?.name}
          </span>
          <span className="md:hidden text-xs text-muted-foreground truncate max-w-[120px]">
            Hi, {displayName}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <ThemeToggle />
        <button
          className="p-2 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          aria-label="Notifications"
        >
          <Bell className="w-5 h-5" />
        </button>
        <AvatarDropdown user={user} />
      </div>
    </header>
  );
}
