"use client";

import { useSession } from "@/lib/auth-client";
import { usePathname } from "next/navigation";
import { Sidebar, SystemRole } from "./sidebar";
import { Topbar } from "./topbar";
import { MobileBottomNav } from "./mobile-bottom-nav";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const pathname = usePathname();

  if (!session?.user) {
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

  const rawRole = (session.user as any)?.role;
  const mappedRole: SystemRole =
    getRoleFromPath(pathname) ||
    (rawRole === 'user' ? 'patient' : rawRole) ||
    'patient';

  return (
    <div className={cn(
      "flex h-dvh bg-background text-foreground overflow-hidden relative",
      isPatient && "patient-theme",
      isDoctor && "doctor-theme",
      isResearcher && "researcher-theme"
    )}>
      <Sidebar role={mappedRole} />
      <div className="flex flex-col flex-1 min-w-0 bg-background text-foreground relative overflow-hidden">
        <Topbar user={session.user} />
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 md:p-6 pb-20 md:pb-6 bg-background text-foreground min-h-0">
          {children}
        </main>
        <MobileBottomNav role={mappedRole} />
      </div>
    </div>
  );
}
