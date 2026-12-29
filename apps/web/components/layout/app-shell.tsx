"use client";

import Link from "next/link";
import { useSession } from "@/lib/auth-client";
import { usePathname } from "next/navigation";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { Sidebar, SystemRole } from "./sidebar";
import { Topbar } from "./topbar";
import { MobileBottomNav } from "./mobile-bottom-nav";
import type { AvatarUser } from "./avatar-dropdown";
import { cn } from "@/lib/utils";

interface AppShellProps {
  children: React.ReactNode;
  initialUser?: AvatarUser | null;
}

export function AppShell({ children, initialUser }: AppShellProps) {
  const { data: session } = useSession();
  const pathname = usePathname();

  const activeUser = (session?.user as AvatarUser | undefined) ?? initialUser ?? null;

  if (!activeUser) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  const isPatient = pathname.startsWith('/patient');
  const isDoctor = pathname.startsWith('/doctor');
  const isResearcher = pathname.startsWith('/researcher');

  const getRoleFromPath = (path: string): SystemRole | null => {
    if (path.startsWith('/doctor')) return 'doctor';
    if (path.startsWith('/researcher')) return 'researcher';
    if (path.startsWith('/admin')) return 'admin';
    if (path.startsWith('/super-admin')) return 'super_admin';
    if (path.startsWith('/patient')) return 'patient';
    return null;
  };

  const rawRole = activeUser.role;
  const mappedRole: SystemRole =
    getRoleFromPath(pathname) ||
    (rawRole === 'user' ? 'patient' : (rawRole as SystemRole)) ||
    'patient';

  const isSuperAdminDemoView =
    rawRole === 'super_admin' && (isPatient || isDoctor || isResearcher);
  const demoViewLabel = isPatient
    ? 'Patient'
    : isDoctor
      ? 'Psychologist'
      : 'Researcher';

  return (
    <div className={cn(
      "flex h-dvh bg-background text-foreground overflow-hidden relative",
      isPatient && "patient-theme",
      isDoctor && "doctor-theme",
      isResearcher && "researcher-theme"
    )}>
      <Sidebar role={mappedRole} />
      <div className="flex flex-col flex-1 min-w-0 bg-background text-foreground relative overflow-hidden">
        <Topbar user={activeUser} />
        {isSuperAdminDemoView && (
          <div className="shrink-0 px-3.5 sm:px-5 py-2 bg-amber-500/12 border-b border-amber-500/30 text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="font-medium truncate">
                Super Admin Demo Mode ({demoViewLabel} View) — Isolated from real patient &amp; psychologist relations.
              </span>
            </div>
            <Link
              href="/super-admin"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to Super Admin
            </Link>
          </div>
        )}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 md:p-6 pb-20 md:pb-6 bg-background text-foreground min-h-0">
          {children}
        </main>
        <MobileBottomNav role={mappedRole} />
      </div>
    </div>
  );
}
