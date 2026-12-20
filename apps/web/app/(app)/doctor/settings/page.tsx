"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchDoctorProfile, updateDoctorSettings } from "@/lib/api/doctor";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Bell,
  CheckCircle2,
  Globe,
  Save,
  FlaskConical,
  ArrowRight,
  Palette,
  Stethoscope,
  SlidersHorizontal,
  ShieldCheck,
  CalendarClock,
  User,
  Sparkles,
} from "lucide-react";
import { fetchResearcherStatus, toggleResearcherMode } from "@/lib/api/researcher";
import { ThemeSelector } from "@/components/layout/theme-toggle";
import Link from "next/link";

const LANGUAGE_OPTIONS = [
  { code: "en", label: "English (US)", native: "English" },
  { code: "bn", label: "Bengali", native: "বাংলা" },
  { code: "es", label: "Spanish", native: "Español" },
  { code: "fr", label: "French", native: "Français" },
] as const;

function SettingsSkeleton() {
  return (
    <div className="space-y-6 w-full animate-pulse">
      <div className="h-32 rounded-2xl bg-card border border-border" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <div className="h-56 rounded-2xl bg-card border border-border" />
          <div className="h-52 rounded-2xl bg-card border border-border" />
        </div>
        <div className="lg:col-span-4 space-y-6">
          <div className="h-60 rounded-2xl bg-card border border-border" />
          <div className="h-36 rounded-2xl bg-card border border-border" />
        </div>
      </div>
    </div>
  );
}

export default function DoctorSettingsPage() {
  const queryClient = useQueryClient();

  const { data: profileData, isLoading } = useQuery({
    queryKey: ["doctor-profile"],
    queryFn: fetchDoctorProfile,
  });

  const { data: researcherData, isLoading: loadingResearcher } = useQuery({
    queryKey: ["researcher", "status"],
    queryFn: fetchResearcherStatus,
  });

  const isResearcherActive = Boolean(researcherData?.data?.isEnabled);

  const toggleResearcherMutation = useMutation({
    mutationFn: (enable: boolean) => toggleResearcherMode(enable),
    onSuccess: (res) => {
      const active = res.data?.isEnabled;
      toast.success(
        active ? "Researcher Dashboard activated!" : "Researcher Dashboard deactivated."
      );
      queryClient.invalidateQueries({ queryKey: ["researcher", "status"] });
      queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update researcher dashboard status.");
    },
  });

  const profile = profileData?.data;
  const settings = profile?.settings;

  const [autoAcceptBooking, setAutoAcceptBooking] = useState(true);
  const [notificationEnabled, setNotificationEnabled] = useState(true);
  const [language, setLanguage] = useState("en");

  useEffect(() => {
    if (settings) {
      setAutoAcceptBooking(Boolean(settings.autoAcceptBooking));
      setNotificationEnabled(settings.notificationEnabled ?? true);
      setLanguage(settings.language || "en");
    }
  }, [settings]);

  const updateSettingsMutation = useMutation({
    mutationFn: (data: {
      autoAcceptBooking: boolean;
      notificationEnabled: boolean;
      language: string;
    }) => updateDoctorSettings(data),
    onSuccess: () => {
      toast.success("Psychologist workstation preferences saved.");
      queryClient.invalidateQueries({ queryKey: ["doctor-profile"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update settings");
    },
  });

  const handleSaveSettings = () => {
    updateSettingsMutation.mutate({
      autoAcceptBooking,
      notificationEnabled,
      language,
    });
  };

  if (isLoading) {
    return <SettingsSkeleton />;
  }

  const displayName = profile?.user?.name || profile?.name || "Dr. Practitioner";
  const displayEmail = profile?.user?.email || profile?.email || "";

  return (
    <div className="space-y-6 w-full pb-12">
      {/* Unified Clinical Workstation Header */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-teal-500/10 via-card to-indigo-500/8 dark:from-teal-950/60 dark:via-card dark:to-slate-900/80 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                  Workstation Settings
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Clinician Console
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Configure booking automation, clinical notifications, theme appearance, language, and researcher access for{" "}
                <span className="text-foreground/90 font-medium">{displayName}</span>
                {displayEmail ? ` (${displayEmail})` : ""}.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div className="inline-flex items-center p-1 rounded-xl bg-background/80 border border-border">
              <Link
                href="/doctor/profile"
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground transition-colors inline-flex items-center gap-1.5"
              >
                <Stethoscope className="w-3.5 h-3.5" />
                Profile &amp; Schedule
              </Link>
              <Link
                href="/doctor/settings"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 text-white shadow-2xs inline-flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Settings
              </Link>
            </div>

            <button
              type="button"
              onClick={handleSaveSettings}
              disabled={updateSettingsMutation.isPending}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {updateSettingsMutation.isPending ? "Saving..." : "Save Preferences"}
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Workflow Automation & Appearance */}
        <div className="lg:col-span-8 space-y-6">
          {/* Card 1: Clinical Workflow & Alerts */}
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="border-b border-border/60 pb-3.5">
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Clinical Workflow &amp; Alerts
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Control how incoming patient bookings and clinical risk alerts are handled.
              </p>
            </div>

            <div className="space-y-3">
              {/* Auto-Accept Switch Row */}
              <div className="p-4 rounded-xl border border-border/80 bg-background/60 flex items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-teal-500/12 text-teal-700 dark:text-teal-300 border border-teal-500/20 shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-foreground">
                        Auto-Accept Patient Bookings
                      </h3>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-semibold border",
                          autoAcceptBooking
                            ? "bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25"
                            : "bg-muted text-muted-foreground border-border"
                        )}
                      >
                        {autoAcceptBooking ? "Automatic" : "Manual Review"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Automatically confirm appointment requests that fall within your enabled slots and working days.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={autoAcceptBooking}
                  onClick={() => setAutoAcceptBooking(!autoAcceptBooking)}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-teal-500/30",
                    autoAcceptBooking ? "bg-teal-600" : "bg-muted"
                  )}
                >
                  <span
                    className={cn(
                      "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out",
                      autoAcceptBooking ? "translate-x-5" : "translate-x-0"
                    )}
                  />
                </button>
              </div>

              {/* Notification Alerts Switch Row */}
              <div className="p-4 rounded-xl border border-border/80 bg-background/60 flex items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/20 shrink-0 mt-0.5">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-foreground">
                        System Notification Alerts
                      </h3>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-semibold border",
                          notificationEnabled
                            ? "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25"
                            : "bg-muted text-muted-foreground border-border"
                        )}
                      >
                        {notificationEnabled ? "Enabled" : "Muted"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Receive instant alerts for urgent patient risk changes, new bookings, and upcoming session starts.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationEnabled}
                  onClick={() => setNotificationEnabled(!notificationEnabled)}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-teal-500/30",
                    notificationEnabled ? "bg-teal-600" : "bg-muted"
                  )}
                >
                  <span
                    className={cn(
                      "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out",
                      notificationEnabled ? "translate-x-5" : "translate-x-0"
                    )}
                  />
                </button>
              </div>
            </div>
          </section>

          {/* Card 2: Appearance & Localization */}
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="border-b border-border/60 pb-3.5">
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Palette className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Appearance &amp; Localization
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Customize your visual theme and preferred interface language.
              </p>
            </div>

            {/* Theme Selector Row */}
            <div className="p-4 rounded-xl border border-border/80 bg-background/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">Workspace Theme</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Switch between the calm deep-teal dark mode and the low-glare neutral light mode.
                </p>
              </div>
              <ThemeSelector className="self-start sm:self-center shrink-0" />
            </div>

            {/* Language Selector Grid */}
            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                System Interface Language
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {LANGUAGE_OPTIONS.map((opt) => {
                  const isSelected = language === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setLanguage(opt.code)}
                      className={cn(
                        "p-3 rounded-xl border text-left transition-all cursor-pointer",
                        isSelected
                          ? "bg-teal-500/12 border-teal-500/45 ring-1 ring-teal-500/25 shadow-2xs"
                          : "bg-background/60 border-border hover:bg-muted/50"
                      )}
                    >
                      <p className="text-xs font-bold text-foreground">{opt.native}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{opt.label}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-3 flex-wrap">
              <p className="text-[11px] text-muted-foreground">
                Preferences apply across your clinician console.
              </p>
              <button
                type="button"
                onClick={handleSaveSettings}
                disabled={updateSettingsMutation.isPending}
                className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {updateSettingsMutation.isPending ? "Saving..." : "Save Preferences"}
              </button>
            </div>
          </section>
        </div>

        {/* Right Column: Researcher Workspace & Quick Shortcuts */}
        <div className="lg:col-span-4 space-y-6">
          {/* Researcher Workspace Card */}
          <div className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/10 via-card to-violet-500/10 p-5 shadow-2xs space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 shrink-0">
                <FlaskConical className="w-5 h-5" />
              </div>
              <span
                className={cn(
                  "text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider",
                  isResearcherActive
                    ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30"
                    : "bg-muted text-muted-foreground border-border"
                )}
              >
                {isResearcherActive ? "Active" : "Inactive"}
              </span>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-foreground">
                Researcher Dashboard &amp; Clinical Studies
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Lead mental health studies, publish custom screening questionnaires, and analyze anonymized datasets directly from Healer.
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => toggleResearcherMutation.mutate(!isResearcherActive)}
                disabled={toggleResearcherMutation.isPending || loadingResearcher}
                className={cn(
                  "w-full px-3.5 py-2 rounded-xl text-xs font-semibold shadow-2xs transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5",
                  isResearcherActive
                    ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                    : "bg-card border border-border text-foreground hover:bg-muted"
                )}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isResearcherActive ? "Researcher Mode Enabled" : "Enable Researcher Workspace"}
              </button>

              {isResearcherActive && (
                <Link
                  href="/researcher"
                  className="w-full px-3.5 py-2 border border-indigo-500/30 bg-background/80 hover:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  Open Researcher Dashboard
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>

          {/* Quick Links Card */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Quick Actions
            </h3>
            <div className="space-y-2">
              <Link
                href="/doctor/profile"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background/60 hover:bg-muted/60 text-xs font-semibold text-foreground flex items-center justify-between transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Edit Slots, Fees &amp; Days Off
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
              </Link>
              <Link
                href="/patient"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background/60 hover:bg-muted/60 text-xs font-semibold text-foreground flex items-center justify-between transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <User className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Switch to Patient Dashboard
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
