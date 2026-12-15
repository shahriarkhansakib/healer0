"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import { fetchDoctorVerificationStatus } from "@/lib/api/doctor";
import { DoctorVerificationModal } from "./doctor-verification-modal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  Bot,
  Calendar,
  Clock,
  FileText,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Pill,
  Settings,
  ShieldAlert,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";

const LOCKED_SECTIONS = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Appointments", icon: Calendar },
  { label: "Patient Chat", icon: MessageSquare },
  { label: "Counseling", icon: Bot },
  { label: "Patient Records", icon: Users },
  { label: "Session Notes", icon: FileText },
  { label: "Prescriptions", icon: Pill },
  { label: "Psychologist Profile", icon: UserCheck },
  { label: "Settings", icon: Settings },
];

export function DoctorVerificationGate({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const [modalOpen, setModalOpen] = useState(false);

  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const isSuperAdmin = userRole === "super_admin";

  const { data, isLoading } = useQuery({
    queryKey: ["doctor-verification-status"],
    queryFn: () => fetchDoctorVerificationStatus(),
    enabled: !!session?.user && !isSuperAdmin,
  });

  if (isSuperAdmin) {
    return <>{children}</>;
  }

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-16 bg-muted rounded-2xl" />
        <div className="h-72 bg-card border border-border rounded-2xl" />
      </div>
    );
  }

  const verificationStatus = data?.data?.verificationStatus ?? "unverified";
  const submission = data?.data?.submission ?? null;

  if (verificationStatus === "verified") {
    return <>{children}</>;
  }

  const isPending = verificationStatus === "pending";
  const isRejected = verificationStatus === "rejected";

  return (
    <div className="space-y-6">
      {/* Clickable Verification Banner */}
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className={cn(
          "w-full text-left rounded-2xl border p-4 sm:p-5 transition-all cursor-pointer shadow-xs hover:shadow-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4",
          isPending
            ? "bg-sky-50 border-sky-200 text-sky-950 hover:bg-sky-100/70 dark:bg-sky-950/45 dark:border-sky-800/70 dark:text-sky-100 dark:hover:bg-sky-950/65"
            : isRejected
              ? "bg-rose-50 border-rose-200 text-rose-950 hover:bg-rose-100/70 dark:bg-rose-950/45 dark:border-rose-800/70 dark:text-rose-100 dark:hover:bg-rose-950/65"
              : "bg-amber-50 border-amber-200 text-amber-950 hover:bg-amber-100/70 dark:bg-amber-950/45 dark:border-amber-800/70 dark:text-amber-100 dark:hover:bg-amber-950/65",
        )}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={cn(
              "p-2.5 rounded-xl shrink-0 mt-0.5",
              isPending
                ? "bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300"
                : isRejected
                  ? "bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300"
                  : "bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300",
            )}
          >
            {isPending ? (
              <Clock className="w-5 h-5" />
            ) : isRejected ? (
              <XCircle className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>

          <div className="space-y-1">
            <p className="text-sm font-bold">
              {isPending
                ? "Verification Pending Super Admin Approval"
                : isRejected
                  ? "Verification Rejected — Action Required"
                  : "Psychologist Verification Required"}
            </p>
            <p className="text-xs opacity-85 leading-relaxed">
              {isPending
                ? "Your credentials have been submitted and are under review by a Super Admin. All clinical sections remain locked until approved. Click to review or update your submission."
                : isRejected
                  ? submission?.rejectionReason ||
                    "Your verification request was rejected. Click here to update your documents and resubmit."
                  : "Your psychologist account is currently unverified. Click this banner to submit your NID, qualifications, and certificates so a Super Admin can verify your account."}
            </p>
          </div>
        </div>

        <span
          className={cn(
            "inline-flex items-center justify-center px-4 py-2 rounded-xl text-xs font-semibold shrink-0 shadow-2xs",
            isPending
              ? "bg-sky-700 dark:bg-sky-600 text-white"
              : isRejected
                ? "bg-rose-700 dark:bg-rose-600 text-white"
                : "bg-amber-700 dark:bg-amber-600 text-white",
          )}
        >
          {isPending ? "View Submission" : isRejected ? "Resubmit Credentials" : "Verify Now"}
        </span>
      </button>

      {/* Locked Dashboard Sections State */}
      <div className="bg-[#f6fbf9] border border-emerald-200/80 dark:bg-card dark:border-border rounded-2xl p-6 sm:p-8 shadow-xs">
        <div className="max-w-2xl mx-auto text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-100/80 border border-emerald-200 text-teal-700 dark:bg-teal-500/15 dark:border-teal-500/30 dark:text-teal-300 flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-slate-900 dark:text-foreground">
              Psychologist Dashboard Locked
            </h2>
            <p className="text-sm text-slate-600 dark:text-muted-foreground">
              Every section in the psychologist dashboard is locked until your credentials are verified by a Super Admin.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 text-left">
            {LOCKED_SECTIONS.map((section) => {
              const Icon = section.icon;
              return (
                <div
                  key={section.label}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-emerald-200/70 bg-[#edf6f2] text-slate-600 dark:border-border dark:bg-muted/60 dark:text-muted-foreground select-none"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 text-slate-400 dark:text-muted-foreground/70" />
                    <span className="text-xs font-medium truncate">{section.label}</span>
                  </div>
                  <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-muted-foreground/70" />
                </div>
              );
            })}
          </div>

          <div className="pt-3 flex items-center justify-center gap-3">
            <Button
              type="button"
              onClick={() => setModalOpen(true)}
              className="bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 dark:text-slate-950 text-white rounded-xl px-5"
            >
              <ShieldAlert className="w-4 h-4 mr-2" />
              {isPending
                ? "Review Submitted Credentials"
                : isRejected
                  ? "Update & Resubmit Credentials"
                  : "Complete Verification"}
            </Button>
          </div>
        </div>
      </div>

      <DoctorVerificationModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        defaultName={session?.user?.name ?? ""}
        defaultEmail={session?.user?.email ?? ""}
        existingSubmission={submission}
      />
    </div>
  );
}
