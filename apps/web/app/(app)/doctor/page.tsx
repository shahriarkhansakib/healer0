"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { fetchDoctorOverview } from "@/lib/api/doctor";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Calendar, Pill, Users, Star, AlertTriangle, MessageSquare } from "lucide-react";

function StatCard({ label, value, icon, accent }: { label: string; value: string | number; icon: React.ReactNode; accent: string }) {
  return (
    <div className={cn(
      "rounded-xl border p-5 flex items-start gap-4 transition-shadow hover:shadow-md",
      "bg-card border-border"
    )}>
      <div className={cn("p-3 rounded-lg shrink-0", accent)}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground font-medium">{label}</p>
        <p className="text-2xl font-bold text-foreground mt-0.5">{value}</p>
      </div>
    </div>
  );
}

function formatTime(date: string | Date) {
  return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(date: string | Date) {
  return new Date(date).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

const statusColors: Record<string, string> = {
  'scheduled': 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25',
  'in-progress': 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  'completed': 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  'canceled': 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/25',
};

const riskColors: Record<string, string> = {
  'Low': 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  'Moderate': 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  'High': 'bg-orange-500/12 text-orange-700 dark:text-orange-300',
  'Critical': 'bg-red-500/12 text-red-700 dark:text-red-300',
};

export default function DoctorDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ['doctor-overview'],
    queryFn: () => fetchDoctorOverview(),
  });

  const { data: unreadData } = useQuery<{ unreadCount: number }>({
    queryKey: ['messages', 'unread-count'],
    queryFn: () => apiFetch<{ unreadCount: number }>('/messages/unread-count'),
    refetchInterval: 5000,
  });
  const unreadCount = unreadData?.unreadCount ?? 0;

  const stats = data?.data;

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-48 bg-muted rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <div key={i} className="h-24 bg-card border border-border rounded-xl" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Psychologist Dashboard</h1>
          <p className="text-muted-foreground mt-1">Welcome back. Here&apos;s your clinical overview for today.</p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/doctor/messages"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer hover:shadow-md"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Chat with Patients</span>
            {unreadCount > 0 && (
              <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-teal-800 shadow-2xs animate-pulse">
                {unreadCount} New
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Today's Appointments"
          value={stats?.todayAppointmentsCount ?? 0}
          icon={<Calendar className="w-5 h-5 text-teal-600 dark:text-teal-400" />}
          accent="bg-teal-500/12"
        />
        <StatCard
          label="Total Prescriptions"
          value={stats?.pendingPrescriptionsCount ?? 0}
          icon={<Pill className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />}
          accent="bg-indigo-500/12"
        />
        <StatCard
          label="Active Patients"
          value={stats?.activePatientsCount ?? 0}
          icon={<Users className="w-5 h-5 text-sky-600 dark:text-sky-400" />}
          accent="bg-sky-500/12"
        />
        <StatCard
          label="Avg. Patient Rating"
          value={stats?.avgRating ? `${stats.avgRating} / 5` : 'N/A'}
          icon={<Star className="w-5 h-5 text-amber-500 dark:text-amber-400" />}
          accent="bg-amber-500/12"
        />
      </div>

      {/* Two Column Layout: Today's Schedule + High Risk Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Schedule */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="text-lg font-semibold text-foreground mb-4">Today&apos;s Schedule</h2>
          {(!stats?.todayAppointments || stats.todayAppointments.length === 0) ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No appointments scheduled for today.</p>
          ) : (
            <div className="space-y-3">
              {stats.todayAppointments.map((appt: any) => (
                <div key={appt.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/55 border border-border/70">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground text-sm truncate">{appt.patientName}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{appt.reason}</p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 ml-4">
                    <span className="text-xs text-muted-foreground font-medium">
                      {formatTime(appt.appointmentDate)}
                    </span>
                    <span className={cn(
                      "text-xs px-2 py-0.5 rounded-full border font-medium",
                      statusColors[appt.status] || 'bg-muted text-muted-foreground border-border'
                    )}>
                      {appt.status}
                    </span>
                    <Link
                      href={`/doctor/messages?patientId=${appt.patientId || ''}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500/12 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 text-xs font-medium border border-teal-500/25 transition-colors"
                      title={`Chat with ${appt.patientName || 'patient'}`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>Chat</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* High Risk Patient Alerts */}
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-4 h-4 text-orange-500" />
            <h2 className="text-lg font-semibold text-foreground">Patient Risk Alerts</h2>
          </div>
          {(!stats?.criticalPatients || stats.criticalPatients.length === 0) ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No high-risk or critical patients at this time.</p>
          ) : (
            <div className="space-y-3">
              {stats.criticalPatients.map((patient: any) => (
                <div key={patient.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/55 border border-border/70">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground text-sm">{patient.patientName}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{patient.condition}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={cn(
                      "text-xs px-2.5 py-0.5 rounded-full font-semibold",
                      riskColors[patient.riskLevel] || 'bg-muted text-muted-foreground'
                    )}>
                      {patient.riskLevel}
                    </span>
                    <Link
                      href={`/doctor/messages?patientId=${patient.patientId || patient.id || ''}`}
                      className="inline-flex items-center gap-1 p-1.5 rounded-lg bg-card hover:bg-teal-500/12 text-muted-foreground hover:text-teal-700 dark:hover:text-teal-300 border border-border transition-colors"
                      title={`Open chat with ${patient.patientName}`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
