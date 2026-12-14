"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useSidebarStore } from "@/hooks/use-sidebar-store";
import { Lock } from "lucide-react";

interface SidebarNavLinkProps {
  href: string;
  icon: React.ReactNode;
  label: string;
  isCollapsed?: boolean;
  isSubItem?: boolean;
  locked?: boolean;
  onClick?: () => void;
}

export function SidebarNavLink({ href, icon, label, isCollapsed, isSubItem, locked, onClick }: SidebarNavLinkProps) {
  const pathname = usePathname();
  const { setMobileOpen } = useSidebarStore();
  const isBaseDashboard = ['/patient', '/doctor', '/researcher', '/admin', '/super-admin'].includes(href);
  const isActive = isBaseDashboard ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  const isDoctorRoute = pathname.startsWith('/doctor');
  const isResearcherRoute = pathname.startsWith('/researcher');

  return (
    <Link
      href={href}
      title={isCollapsed ? label : undefined}
      onClick={() => {
        setMobileOpen(false);
        onClick?.();
      }}
      className={cn(
        "relative flex items-center gap-3 rounded-xl transition-all duration-200 group cursor-pointer",
        isSubItem ? "px-3 pl-8 py-2 text-[13px] font-medium" : "px-3 py-2.5 text-sm font-medium",
        isDoctorRoute
          ? isActive
            ? "bg-teal-500/12 text-teal-800 dark:text-teal-300 font-semibold shadow-xs border border-teal-500/20"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
          : isResearcherRoute
            ? isActive
              ? "bg-fuchsia-500/12 text-fuchsia-900 dark:text-fuchsia-200 font-semibold shadow-xs border border-fuchsia-500/25"
              : "text-muted-foreground hover:bg-fuchsia-500/8 hover:text-foreground"
            : isActive
              ? "bg-secondary text-secondary-foreground font-semibold"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
        isCollapsed && "justify-center px-2",
        locked && "opacity-65"
      )}
    >
      {/* Active indicator bar */}
      {isActive && (
        <span className={cn(
          "absolute left-0 top-2 bottom-2 w-1 rounded-r-full shadow-xs",
          isDoctorRoute ? "bg-teal-600 dark:bg-teal-400" : isResearcherRoute ? "bg-fuchsia-600 dark:bg-fuchsia-400" : "bg-primary"
        )} />
      )}
      <span className={cn(
        "transition-transform duration-200 group-hover:scale-110 shrink-0",
        isDoctorRoute
          ? isActive ? "text-teal-600 dark:text-teal-400" : "text-muted-foreground group-hover:text-foreground"
          : isResearcherRoute
            ? isActive ? "text-fuchsia-600 dark:text-fuchsia-400" : "text-muted-foreground group-hover:text-fuchsia-600 dark:group-hover:text-fuchsia-400"
            : isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
      )}>
        {icon}
      </span>
      {!isCollapsed && (
        <>
          <span className="truncate tracking-tight flex-1">{label}</span>
          {locked && <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400" />}
        </>
      )}
    </Link>
  );
}
