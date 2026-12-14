"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSidebarStore } from "@/hooks/use-sidebar-store";
import { cn } from "@/lib/utils";
import { 
  Activity, 
  Smile, 
  HeartPulse, 
  Calendar, 
  Menu, 
  LayoutDashboard, 
  MessageSquare, 
  Users, 
  FlaskConical, 
  BarChart3, 
  ShieldCheck, 
  ShieldAlert 
} from "lucide-react";
import { SystemRole } from "./sidebar";

interface MobileBottomNavProps {
  role: SystemRole;
}

interface BottomTab {
  href?: string;
  label: string;
  icon: React.ReactNode;
  isAction?: boolean;
}

export function MobileBottomNav({ role }: MobileBottomNavProps) {
  const pathname = usePathname();
  const { toggleMobile } = useSidebarStore();

  const isDoctor = role === 'doctor' || pathname.startsWith('/doctor');
  const isResearcher = role === 'researcher' || pathname.startsWith('/researcher');

  const getTabs = (): BottomTab[] => {
    switch (role) {
      case 'doctor':
        return [
          { href: '/doctor', label: 'Overview', icon: <LayoutDashboard className="w-5 h-5" /> },
          { href: '/doctor/appointments', label: 'Appointments', icon: <Calendar className="w-5 h-5" /> },
          { href: '/doctor/messages', label: 'Chat', icon: <MessageSquare className="w-5 h-5" /> },
          { href: '/doctor/patients', label: 'Patients', icon: <Users className="w-5 h-5" /> },
          { label: 'Menu', icon: <Menu className="w-5 h-5" />, isAction: true },
        ];
      case 'researcher':
        return [
          { href: '/researcher', label: 'Overview', icon: <LayoutDashboard className="w-5 h-5" /> },
          { href: '/researcher/projects', label: 'Studies', icon: <FlaskConical className="w-5 h-5" /> },
          { href: '/researcher/participants', label: 'Participants', icon: <Users className="w-5 h-5" /> },
          { href: '/researcher/analytics', label: 'Insights', icon: <BarChart3 className="w-5 h-5" /> },
          { label: 'Menu', icon: <Menu className="w-5 h-5" />, isAction: true },
        ];
      case 'admin':
        return [
          { href: '/admin', label: 'Overview', icon: <ShieldCheck className="w-5 h-5" /> },
          { href: '/admin/users', label: 'Users', icon: <Users className="w-5 h-5" /> },
          { label: 'Menu', icon: <Menu className="w-5 h-5" />, isAction: true },
        ];
      case 'super_admin':
        return [
          { href: '/super-admin', label: 'Overview', icon: <ShieldAlert className="w-5 h-5" /> },
          { href: '/super-admin/admins', label: 'Admins', icon: <ShieldCheck className="w-5 h-5" /> },
          { label: 'Menu', icon: <Menu className="w-5 h-5" />, isAction: true },
        ];
      case 'patient':
      default:
        return [
          { href: '/patient', label: 'Overview', icon: <Activity className="w-5 h-5" /> },
          { href: '/patient/mood', label: 'Self Care', icon: <Smile className="w-5 h-5" /> },
          { href: '/patient/therapy', label: 'Therapy', icon: <HeartPulse className="w-5 h-5" /> },
          { href: '/patient/appointments', label: 'Visits', icon: <Calendar className="w-5 h-5" /> },
          { label: 'Menu', icon: <Menu className="w-5 h-5" />, isAction: true },
        ];
    }
  };

  const tabs = getTabs();

  return (
    <nav 
      aria-label="Mobile Bottom Navigation"
      className="fixed bottom-0 inset-x-0 z-30 md:hidden border-t border-border bg-card/95 text-card-foreground backdrop-blur-lg select-none shadow-[0_-4px_16px_rgba(0,0,0,0.08)] dark:shadow-[0_-4px_16px_rgba(0,0,0,0.35)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="flex items-center justify-around h-15 px-2 max-w-lg mx-auto">
        {tabs.map((tab) => {
          if (tab.isAction) {
            return (
              <button
                key={tab.label}
                type="button"
                onClick={toggleMobile}
                className="flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl transition-all cursor-pointer text-muted-foreground hover:text-foreground active:scale-95"
                aria-label="Open full navigation menu"
              >
                <div className="p-1 rounded-lg">
                  {tab.icon}
                </div>
                <span className="text-[10px] font-semibold tracking-tight leading-none mt-0.5">
                  {tab.label}
                </span>
              </button>
            );
          }

          const isBaseDashboard = ['/patient', '/doctor', '/researcher', '/admin', '/super-admin'].includes(tab.href!);
          const isActive = isBaseDashboard 
            ? pathname === tab.href 
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);

          return (
            <Link
              key={tab.href}
              href={tab.href!}
              className={cn(
                "flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl transition-all cursor-pointer relative",
                isDoctor
                  ? isActive
                    ? "text-teal-700 dark:text-teal-300 font-bold"
                    : "text-muted-foreground hover:text-foreground"
                  : isResearcher
                    ? isActive
                      ? "text-fuchsia-700 dark:text-fuchsia-300 font-bold"
                      : "text-muted-foreground hover:text-foreground"
                    : isActive
                      ? "text-primary font-bold"
                      : "text-muted-foreground hover:text-foreground"
              )}
            >
              {/* Active top pill indicator */}
              {isActive && (
                <span 
                  className={cn(
                    "absolute -top-1 w-6 h-1 rounded-full",
                    isDoctor ? "bg-teal-600 dark:bg-teal-400" : isResearcher ? "bg-fuchsia-600 dark:bg-fuchsia-400" : "bg-primary"
                  )} 
                />
              )}
              <div className={cn(
                "p-1 rounded-lg transition-transform",
                isActive && "scale-110",
                isDoctor && isActive && "text-teal-600 dark:text-teal-400",
                isResearcher && isActive && "text-fuchsia-600 dark:text-fuchsia-400",
                !isDoctor && !isResearcher && isActive && "text-primary"
              )}>
                {tab.icon}
              </div>
              <span className="text-[10px] font-semibold tracking-tight leading-none mt-0.5 truncate max-w-full">
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
