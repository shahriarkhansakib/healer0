"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchDoctorProfile,
  updateDoctorProfile,
  addDoctorQualification,
  fetchDoctorReviews,
} from "@/lib/api/doctor";
import { cn } from "@/lib/utils";
import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { ProfileAvatarUploader } from "@/components/features/profile/profile-avatar-uploader";
import {
  User,
  Clock,
  Award,
  Star,
  Save,
  Calendar,
  CalendarOff,
  Video,
  MessageSquare,
  MapPin,
  Plus,
  Trash2,
  Check,
  Banknote,
  X,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  Building2,
  Eye,
} from "lucide-react";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const SLOT_DURATIONS = [30, 45, 60] as const;

type ConsultationModeKey = "Video" | "Chat" | "Physical";

interface ConsultationModeOption {
  enabled: boolean;
  fee: number;
}

interface ConsultationModesConfig {
  Video: ConsultationModeOption;
  Chat: ConsultationModeOption;
  Physical: ConsultationModeOption;
}

interface PersonalOffDate {
  date: string;
  reason?: string;
}

interface DoctorQualification {
  id: string;
  degree: string;
  institution: string;
  year: number;
}

interface DoctorReview {
  id: string;
  patientName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

function formatSlotTime(time24: string): string {
  const [h, m] = time24.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const displayH = h % 12 === 0 ? 12 : h % 12;
  const ampm = h >= 12 ? "PM" : "AM";
  return `${displayH}:${String(m).padStart(2, "0")} ${ampm}`;
}

function generateTimeSlots(startTime: string, endTime: string, durationMinutes: number) {
  const [startH, startM] = startTime.split(":").map(Number);
  const [endH, endM] = endTime.split(":").map(Number);
  if (
    Number.isNaN(startH) ||
    Number.isNaN(startM) ||
    Number.isNaN(endH) ||
    Number.isNaN(endM) ||
    durationMinutes < 15
  ) {
    return [];
  }

  const startTotal = startH * 60 + startM;
  const endTotal = endH * 60 + endM;
  const slots: Array<{ time: string; formattedTime: string }> = [];

  for (let current = startTotal; current + durationMinutes <= endTotal; current += durationMinutes) {
    const h = Math.floor(current / 60);
    const m = current % 60;
    const time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    slots.push({
      time,
      formattedTime: formatSlotTime(time),
    });
  }

  return slots;
}

const MODE_META: Array<{
  key: ConsultationModeKey;
  label: string;
  desc: string;
  icon: typeof Video;
}> = [
  {
    key: "Video",
    label: "Telehealth Video",
    desc: "Encrypted HD video session",
    icon: Video,
  },
  {
    key: "Chat",
    label: "Encrypted Chat",
    desc: "Private text consultation",
    icon: MessageSquare,
  },
  {
    key: "Physical",
    label: "Clinic Visit",
    desc: "In-person meeting at clinic",
    icon: MapPin,
  },
];

function ProfileSkeleton() {
  return (
    <div className="space-y-6 w-full animate-pulse">
      <div className="h-36 rounded-2xl bg-card border border-border" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-20 rounded-xl bg-card border border-border" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <div className="h-56 rounded-2xl bg-card border border-border" />
          <div className="h-64 rounded-2xl bg-card border border-border" />
          <div className="h-64 rounded-2xl bg-card border border-border" />
        </div>
        <div className="lg:col-span-4 space-y-6">
          <div className="h-52 rounded-2xl bg-card border border-border" />
          <div className="h-64 rounded-2xl bg-card border border-border" />
        </div>
      </div>
    </div>
  );
}

export default function DoctorProfilePage() {
  const queryClient = useQueryClient();

  const { data: profileData, isLoading } = useQuery({
    queryKey: ["doctor-profile"],
    queryFn: fetchDoctorProfile,
  });

  const { data: reviewsData } = useQuery({
    queryKey: ["doctor-reviews"],
    queryFn: fetchDoctorReviews,
  });

  const profile = profileData?.data;
  const reviews: DoctorReview[] = reviewsData?.data || [];

  const [specialization, setSpecialization] = useState("");
  const [hospitalAffiliation, setHospitalAffiliation] = useState("");
  const [bio, setBio] = useState("");

  // Weekly availability & duty schedule
  const [availableDays, setAvailableDays] = useState<string[]>([
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ]);
  const [dutyStartTime, setDutyStartTime] = useState("09:00");
  const [dutyEndTime, setDutyEndTime] = useState("18:00");
  const [slotDurationMinutes, setSlotDurationMinutes] = useState<number>(45);
  const [customSlots, setCustomSlots] = useState<string[] | null>(null);
  const [extraSlots, setExtraSlots] = useState<string[]>([]);
  const [removedSlots, setRemovedSlots] = useState<string[]>([]);
  const [newSlotTime, setNewSlotTime] = useState<string>("");

  // Consultation modes with per-mode visit fees
  const [consultationModes, setConsultationModes] = useState<ConsultationModesConfig>({
    Video: { enabled: true, fee: 1200 },
    Chat: { enabled: true, fee: 900 },
    Physical: { enabled: true, fee: 1500 },
  });

  // Personal days off (specific calendar dates)
  const [personalOffDates, setPersonalOffDates] = useState<PersonalOffDate[]>([]);
  const [newOffDate, setNewOffDate] = useState("");
  const [newOffReason, setNewOffReason] = useState("");

  // Qualifications form
  const [degree, setDegree] = useState("");
  const [institution, setInstitution] = useState("");
  const [year, setYear] = useState(2020);

  useEffect(() => {
    if (!profile) return;
    setSpecialization(profile.specialization || "");
    setHospitalAffiliation(profile.hospitalAffiliation || "");
    setBio(profile.bio || profile.settings?.bio || "");
    setDutyStartTime(profile.dutyStartTime || profile.settings?.dutyStartTime || "09:00");
    setDutyEndTime(profile.dutyEndTime || profile.settings?.dutyEndTime || "18:00");
    setSlotDurationMinutes(profile.slotDurationMinutes || profile.settings?.slotDurationMinutes || 45);

    if (Array.isArray(profile.availableDays) && profile.availableDays.length > 0) {
      setAvailableDays(profile.availableDays);
    } else if (profile.offDay) {
      const lowerOff = String(profile.offDay).toLowerCase();
      setAvailableDays(WEEKDAYS.filter((d) => !lowerOff.includes(d.toLowerCase())));
    }

    if (Array.isArray(profile.customSlots) && profile.customSlots.length > 0) {
      const start = profile.dutyStartTime || profile.settings?.dutyStartTime || "09:00";
      const end = profile.dutyEndTime || profile.settings?.dutyEndTime || "18:00";
      const dur = profile.slotDurationMinutes || profile.settings?.slotDurationMinutes || 45;
      const baseGeneratedList = generateTimeSlots(start, end, dur).map((s) => s.time);
      const baseGeneratedSet = new Set(baseGeneratedList);
      const savedSet = new Set(profile.customSlots as string[]);
      const extras = (profile.customSlots as string[]).filter((t) => !baseGeneratedSet.has(t));
      const removed = baseGeneratedList.filter((t) => !savedSet.has(t));
      setExtraSlots(extras);
      setRemovedSlots(removed);
      setCustomSlots(profile.customSlots);
    } else {
      setExtraSlots([]);
      setRemovedSlots([]);
      setCustomSlots(null);
    }

    const baseFee = profile.visitFee ?? profile.settings?.visitFee ?? 1500;
    const savedModes = profile.consultationModes || profile.settings?.consultationModes;
    if (savedModes) {
      setConsultationModes({
        Video: {
          enabled: savedModes.Video?.enabled ?? true,
          fee: savedModes.Video?.fee ?? baseFee,
        },
        Chat: {
          enabled: savedModes.Chat?.enabled ?? true,
          fee: savedModes.Chat?.fee ?? baseFee,
        },
        Physical: {
          enabled: savedModes.Physical?.enabled ?? true,
          fee: savedModes.Physical?.fee ?? baseFee,
        },
      });
    } else {
      setConsultationModes({
        Video: { enabled: true, fee: baseFee },
        Chat: { enabled: true, fee: baseFee },
        Physical: { enabled: true, fee: baseFee },
      });
    }

    const savedOffDates = profile.personalOffDates || profile.settings?.personalOffDates;
    if (Array.isArray(savedOffDates)) {
      setPersonalOffDates(savedOffDates);
    }
  }, [profile]);

  const generatedSlots = useMemo(
    () => generateTimeSlots(dutyStartTime, dutyEndTime, slotDurationMinutes),
    [dutyStartTime, dutyEndTime, slotDurationMinutes]
  );

  const generatedTimeSet = useMemo(
    () => new Set(generatedSlots.map((s) => s.time)),
    [generatedSlots]
  );

  const allDisplayedSlots = useMemo(() => {
    const removedSet = new Set(removedSlots);
    const mergedMap = new Map<string, { time: string; formattedTime: string; isCustom: boolean }>();
    for (const slot of generatedSlots) {
      if (!removedSet.has(slot.time)) {
        mergedMap.set(slot.time, { ...slot, isCustom: false });
      }
    }
    for (const extraTime of extraSlots) {
      if (!mergedMap.has(extraTime)) {
        mergedMap.set(extraTime, {
          time: extraTime,
          formattedTime: formatSlotTime(extraTime),
          isCustom: true,
        });
      }
    }
    return Array.from(mergedMap.values()).sort((a, b) => a.time.localeCompare(b.time));
  }, [generatedSlots, extraSlots, removedSlots]);

  const effectiveEnabledSlots = useMemo(() => {
    if (!customSlots) {
      return new Set(allDisplayedSlots.map((s) => s.time));
    }
    const validDisplayed = new Set(allDisplayedSlots.map((s) => s.time));
    return new Set(customSlots.filter((t) => validDisplayed.has(t)));
  }, [customSlots, allDisplayedSlots]);

  const enabledModesList = useMemo(
    () => (["Video", "Chat", "Physical"] as ConsultationModeKey[]).filter((k) => consultationModes[k].enabled),
    [consultationModes]
  );

  const startingFee = useMemo(() => {
    if (enabledModesList.length === 0) return 1500;
    return Math.min(...enabledModesList.map((k) => consultationModes[k].fee));
  }, [enabledModesList, consultationModes]);

  const averageRating = useMemo(() => {
    if (reviews.length === 0) return null;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews]);

  const toggleWeekday = (day: string) => {
    setAvailableDays((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) {
          toast.error("Keep at least one available day in your weekly schedule.");
          return prev;
        }
        return prev.filter((d) => d !== day);
      }
      return WEEKDAYS.filter((w) => prev.includes(w) || w === day);
    });
  };

  const toggleSlot = (slotTime: string) => {
    const currentSet = new Set(effectiveEnabledSlots);
    if (currentSet.has(slotTime)) {
      currentSet.delete(slotTime);
    } else {
      currentSet.add(slotTime);
    }
    const nextList = allDisplayedSlots.map((s) => s.time).filter((t) => currentSet.has(t));
    const matchesPureGenerated =
      extraSlots.length === 0 &&
      removedSlots.length === 0 &&
      nextList.length === generatedSlots.length;
    setCustomSlots(matchesPureGenerated ? null : nextList);
  };

  const handleAddCustomSlot = () => {
    if (!newSlotTime) {
      toast.error("Select a time to add a consultation slot.");
      return;
    }
    const currentEnabled = new Set(effectiveEnabledSlots);
    if (currentEnabled.has(newSlotTime)) {
      toast.info(`${formatSlotTime(newSlotTime)} is already active.`);
      setNewSlotTime("");
      return;
    }
    if (removedSlots.includes(newSlotTime)) {
      setRemovedSlots((prev) => prev.filter((t) => t !== newSlotTime));
    } else if (!generatedTimeSet.has(newSlotTime)) {
      setExtraSlots((prev) => (prev.includes(newSlotTime) ? prev : [...prev, newSlotTime].sort()));
    }
    currentEnabled.add(newSlotTime);
    setCustomSlots(Array.from(currentEnabled).sort());
    setNewSlotTime("");
  };

  const handleRemoveSlot = (slotTime: string) => {
    if (generatedTimeSet.has(slotTime)) {
      setRemovedSlots((prev) => (prev.includes(slotTime) ? prev : [...prev, slotTime]));
    } else {
      setExtraSlots((prev) => prev.filter((t) => t !== slotTime));
    }
    const nextEnabled = Array.from(effectiveEnabledSlots)
      .filter((t) => t !== slotTime)
      .sort();
    setCustomSlots(nextEnabled);
  };

  const handleResetSlots = () => {
    setExtraSlots([]);
    setRemovedSlots([]);
    setCustomSlots(null);
  };

  const handleToggleMode = (mode: ConsultationModeKey) => {
    setConsultationModes((prev) => {
      const nextEnabled = !prev[mode].enabled;
      const enabledCount = (["Video", "Chat", "Physical"] as ConsultationModeKey[]).filter((k) =>
        k === mode ? nextEnabled : prev[k].enabled
      ).length;
      if (enabledCount === 0) {
        toast.error("At least one consultation mode must remain enabled.");
        return prev;
      }
      return {
        ...prev,
        [mode]: { ...prev[mode], enabled: nextEnabled },
      };
    });
  };

  const handleModeFeeChange = (mode: ConsultationModeKey, rawValue: string) => {
    const parsed = Math.max(0, Math.min(100000, Number.parseInt(rawValue || "0", 10) || 0));
    setConsultationModes((prev) => ({
      ...prev,
      [mode]: { ...prev[mode], fee: parsed },
    }));
  };

  const handleAddPersonalOffDate = () => {
    if (!newOffDate) {
      toast.error("Select a date for your personal day off.");
      return;
    }
    setPersonalOffDates((prev) => {
      const filtered = prev.filter((item) => item.date !== newOffDate);
      return [
        ...filtered,
        {
          date: newOffDate,
          reason: newOffReason.trim() || "Personal day off",
        },
      ].sort((a, b) => a.date.localeCompare(b.date));
    });
    setNewOffDate("");
    setNewOffReason("");
  };

  const handleRemovePersonalOffDate = (dateToRemove: string) => {
    setPersonalOffDates((prev) => prev.filter((item) => item.date !== dateToRemove));
  };

  const updateProfileMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => updateDoctorProfile(data),
    onSuccess: () => {
      toast.success("Psychologist profile, schedule, and consultation fees saved.");
      queryClient.invalidateQueries({ queryKey: ["doctor-profile"] });
      queryClient.invalidateQueries({ queryKey: ["appointments", "doctors"] });
      queryClient.invalidateQueries({ queryKey: ["appointments", "slots"] });
      queryClient.invalidateQueries({ queryKey: ["psychologist-directory"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update profile");
    },
  });

  const addQualMutation = useMutation({
    mutationFn: (data: { degree: string; institution: string; year: number }) =>
      addDoctorQualification(data),
    onSuccess: () => {
      toast.success("Qualification added");
      queryClient.invalidateQueries({ queryKey: ["doctor-profile"] });
      setDegree("");
      setInstitution("");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to add qualification");
    },
  });

  const handleSaveProfile = () => {
    if (allDisplayedSlots.length === 0) {
      toast.error("Duty end time must be later than duty start time, or add custom slots.");
      return;
    }
    if (effectiveEnabledSlots.size === 0) {
      toast.error("Select at least one consultation slot.");
      return;
    }

    const enabledList = Array.from(effectiveEnabledSlots).sort();
    const matchesPureGenerated =
      extraSlots.length === 0 &&
      removedSlots.length === 0 &&
      enabledList.length === generatedSlots.length &&
      enabledList.every((t) => generatedTimeSet.has(t));

    updateProfileMutation.mutate({
      specialization,
      hospitalAffiliation,
      bio,
      dutyStartTime,
      dutyEndTime,
      availableDays,
      slotDurationMinutes,
      customSlots: matchesPureGenerated ? null : enabledList,
      consultationModes,
      visitFee: startingFee,
      personalOffDates,
    });
  };

  if (isLoading) {
    return <ProfileSkeleton />;
  }

  const displayName = profile?.user?.name || profile?.name || "Dr. Practitioner";
  const displayEmail = profile?.user?.email || profile?.email || "";
  const displayImage: string | null = profile?.image ?? profile?.user?.image ?? null;
  const weeklyOffDays = WEEKDAYS.filter((d) => !availableDays.includes(d));

  return (
    <div className="space-y-6 w-full pb-12">
      {/* Unified Clinical Profile Header */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-teal-500/10 via-card to-sky-500/8 dark:from-teal-950/60 dark:via-card dark:to-slate-900/80 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <ProfileAvatarUploader
              name={displayName}
              imageUrl={displayImage}
              size="lg"
              variant="inline"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
                  {displayName}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {profile?.isVerified ? "Verified Psychologist" : "Pending Verification"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                <span>{displayEmail}</span>
                {specialization && (
                  <>
                    <span className="opacity-40">•</span>
                    <span className="text-foreground/80 font-medium">{specialization}</span>
                  </>
                )}
                {hospitalAffiliation && (
                  <>
                    <span className="opacity-40">•</span>
                    <span>{hospitalAffiliation}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div className="inline-flex items-center p-1 rounded-xl bg-background/80 border border-border">
              <Link
                href="/doctor/profile"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 text-white shadow-2xs inline-flex items-center gap-1.5"
              >
                <Stethoscope className="w-3.5 h-3.5" />
                Profile &amp; Schedule
              </Link>
              <Link
                href="/doctor/settings"
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground transition-colors inline-flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Settings
              </Link>
            </div>

            <button
              type="button"
              onClick={handleSaveProfile}
              disabled={updateProfileMutation.isPending}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {updateProfileMutation.isPending ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      </div>

      {/* Live Schedule KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border bg-card p-4 shadow-2xs flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-500/12 text-teal-700 dark:text-teal-300 border border-teal-500/20 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-muted-foreground">Working Days</p>
            <p className="text-sm font-bold text-foreground truncate">
              {availableDays.length} days / wk
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-2xs flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/20 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-muted-foreground">Active Slots</p>
            <p className="text-sm font-bold text-foreground truncate">
              {effectiveEnabledSlots.size} slots ({slotDurationMinutes}m)
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-2xs flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 flex items-center justify-center shrink-0">
            <Banknote className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-muted-foreground">Starting Fee</p>
            <p className="text-sm font-bold text-foreground truncate">
              ৳{startingFee.toLocaleString()} ({enabledModesList.length} modes)
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-2xs flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/20 flex items-center justify-center shrink-0">
            <CalendarOff className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-muted-foreground">Personal Leave</p>
            <p className="text-sm font-bold text-foreground truncate">
              {personalOffDates.length} {personalOffDates.length === 1 ? "date" : "dates"} blocked
            </p>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Modular Configuration Cards */}
        <div className="lg:col-span-8 space-y-6">
          {/* Card 1: Clinical Identity & Bio */}
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Clinical Identity &amp; Bio
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Shown on your public psychologist directory card and booking header.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-foreground/90">
                  Specialization
                </label>
                <input
                  type="text"
                  placeholder="e.g. CBT & Anxiety Disorders"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  className="w-full px-3 py-2.5 bg-background border border-input rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-foreground/90">
                  Clinic / Hospital Affiliation
                </label>
                <input
                  type="text"
                  placeholder="e.g. Serenity Mind Clinic"
                  value={hospitalAffiliation}
                  onChange={(e) => setHospitalAffiliation(e.target.value)}
                  className="w-full px-3 py-2.5 bg-background border border-input rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground/90">
                Professional Bio
              </label>
              <textarea
                rows={3}
                placeholder="Describe your clinical background, therapeutic modalities, and areas of focus..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full p-3 bg-background border border-input rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500 leading-relaxed"
              />
            </div>
          </section>

          {/* Card 2: Weekly Availability & Personal Days Off */}
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="flex items-center justify-between gap-2 flex-wrap border-b border-border/60 pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Weekly Availability &amp; Personal Days Off
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Choose your recurring weekly schedule and block specific dates for personal reasons.
                </p>
              </div>
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-muted text-muted-foreground font-medium">
                Weekly Off: <strong className="text-foreground">{weeklyOffDays.length > 0 ? weeklyOffDays.join(", ") : "None"}</strong>
              </span>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {WEEKDAYS.map((day) => {
                const isAvailable = availableDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleWeekday(day)}
                    className={cn(
                      "py-2.5 px-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer flex flex-col items-center gap-0.5",
                      isAvailable
                        ? "bg-teal-600 text-white border-teal-600 shadow-xs"
                        : "bg-muted/35 text-muted-foreground border-border hover:bg-muted/70"
                    )}
                  >
                    <span>{day.slice(0, 3)}</span>
                    <span className={cn("text-[9px] font-medium", isAvailable ? "text-teal-100" : "text-amber-600 dark:text-amber-400")}>
                      {isAvailable ? "Open" : "Off"}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Personal Days Off Sub-Section */}
            <div className="pt-4 border-t border-border/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <CalendarOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Personal Days Off (Specific Dates)
                </h3>
                <span className="text-[11px] text-muted-foreground">
                  Patients see these dates marked as Leave
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="date"
                  value={newOffDate}
                  min={new Date().toISOString().split("T")[0]}
                  onChange={(e) => setNewOffDate(e.target.value)}
                  className="px-3 py-2 bg-background border border-input rounded-xl text-xs text-foreground sm:w-44"
                />
                <input
                  type="text"
                  placeholder="Reason (e.g. Personal leave, Conference, Family event)"
                  value={newOffReason}
                  onChange={(e) => setNewOffReason(e.target.value)}
                  className="flex-1 px-3 py-2 bg-background border border-input rounded-xl text-xs text-foreground placeholder:text-muted-foreground"
                />
                <button
                  type="button"
                  onClick={handleAddPersonalOffDate}
                  className="px-3.5 py-2 bg-secondary hover:bg-secondary/80 text-secondary-foreground border border-border rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Block Date
                </button>
              </div>

              {personalOffDates.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {personalOffDates.map((entry) => (
                    <div
                      key={entry.date}
                      className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-amber-500/8 border border-amber-500/25 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold tabular-nums shrink-0">
                          {entry.date}
                        </span>
                        <span className="text-foreground/90 truncate">
                          {entry.reason || "Personal day off"}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemovePersonalOffDate(entry.date)}
                        className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer shrink-0"
                        aria-label={`Remove personal day off on ${entry.date}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  No personal off dates scheduled.
                </p>
              )}
            </div>
          </section>

          {/* Card 3: Duty Hours & Consultation Slots */}
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="flex items-center justify-between gap-2 flex-wrap border-b border-border/60 pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Duty Hours &amp; Consultation Slots
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Auto-generate slots from your duty hours, toggle individual times, or add custom slots.
                </p>
              </div>
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-teal-500/12 text-teal-700 dark:text-teal-300 border border-teal-500/20 font-semibold">
                {effectiveEnabledSlots.size} of {allDisplayedSlots.length} active
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-muted-foreground">
                  Duty Start Time
                </label>
                <input
                  type="time"
                  value={dutyStartTime}
                  onChange={(e) => setDutyStartTime(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-input rounded-xl text-xs text-foreground"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-muted-foreground">
                  Duty End Time
                </label>
                <input
                  type="time"
                  value={dutyEndTime}
                  onChange={(e) => setDutyEndTime(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-input rounded-xl text-xs text-foreground"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-muted-foreground">
                  Session Duration
                </label>
                <select
                  value={slotDurationMinutes}
                  onChange={(e) => {
                    setSlotDurationMinutes(Number(e.target.value));
                    setRemovedSlots([]);
                    setCustomSlots(null);
                  }}
                  className="w-full px-3 py-2 bg-background border border-input rounded-xl text-xs text-foreground"
                >
                  {SLOT_DURATIONS.map((mins) => (
                    <option key={mins} value={mins}>
                      {mins} minutes / session
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Add Individual Consultation Slot Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3.5 rounded-xl bg-muted/35 border border-border/70">
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-foreground">Add Individual Consultation Slot</p>
                <p className="text-[11px] text-muted-foreground">
                  Add any custom start time (even outside regular intervals or evening hours).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="time"
                  value={newSlotTime}
                  onChange={(e) => setNewSlotTime(e.target.value)}
                  className="px-3 py-2 bg-background border border-input rounded-xl text-xs text-foreground w-32"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSlot}
                  className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Slot
                </button>
              </div>
            </div>

            {/* Interactive Slot Toggle & Remove Grid */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-[11px] text-muted-foreground">
                  Click a slot to pause/enable it, or click <span className="font-semibold text-foreground">×</span> to remove any slot:
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setCustomSlots(
                        extraSlots.length > 0 || removedSlots.length > 0
                          ? allDisplayedSlots.map((s) => s.time)
                          : null
                      )
                    }
                    className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Enable All
                  </button>
                  {(extraSlots.length > 0 || removedSlots.length > 0) && (
                    <button
                      type="button"
                      onClick={handleResetSlots}
                      className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                    >
                      Restore Defaults
                    </button>
                  )}
                </div>
              </div>

              {allDisplayedSlots.length === 0 ? (
                <div className="text-xs text-muted-foreground bg-muted/40 border border-border rounded-xl p-4 flex items-center justify-between gap-3">
                  <span>All slots have been removed. Add custom slots above or restore defaults.</span>
                  <button
                    type="button"
                    onClick={handleResetSlots}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Restore Defaults
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                  {allDisplayedSlots.map((slot) => {
                    const isActive = effectiveEnabledSlots.has(slot.time);
                    return (
                      <div
                        key={slot.time}
                        className={cn(
                          "h-9 rounded-xl border text-xs font-semibold flex items-center justify-between transition-all overflow-hidden",
                          isActive
                            ? slot.isCustom
                              ? "bg-sky-500/12 text-sky-800 dark:text-sky-200 border-sky-500/40"
                              : "bg-teal-500/12 text-teal-800 dark:text-teal-200 border-teal-500/40"
                            : "bg-muted/30 text-muted-foreground/60 border-border/60 line-through hover:bg-muted/60"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSlot(slot.time)}
                          className="flex-1 h-full px-2.5 flex items-center justify-between cursor-pointer min-w-0"
                        >
                          <span className="truncate">{slot.formattedTime}</span>
                          {isActive && (
                            <Check
                              className={cn(
                                "w-3 h-3 shrink-0 ml-1",
                                slot.isCustom
                                  ? "text-sky-600 dark:text-sky-400"
                                  : "text-teal-600 dark:text-teal-400"
                              )}
                            />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSlot(slot.time)}
                          title={`Remove ${slot.formattedTime}`}
                          className={cn(
                            "h-full px-1.5 transition-colors cursor-pointer shrink-0 border-l hover:bg-destructive/15 hover:text-destructive",
                            slot.isCustom
                              ? "text-sky-700/80 dark:text-sky-300/80 border-sky-500/20"
                              : "text-muted-foreground border-border/60"
                          )}
                          aria-label={`Remove slot ${slot.formattedTime}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Card 4: Consultation Modes & Visit Fees */}
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap border-b border-border/60 pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Banknote className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Consultation Modes &amp; Visit Fees
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Enable the formats you offer and customize the visit fee for each mode (BDT ৳).
                </p>
              </div>
              <span className="text-xs font-semibold text-primary">
                Starting from ৳{startingFee.toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {MODE_META.map(({ key, label, desc, icon: Icon }) => {
                const modeConfig = consultationModes[key];
                return (
                  <div
                    key={key}
                    className={cn(
                      "p-4 rounded-xl border transition-all space-y-3.5",
                      modeConfig.enabled
                        ? "bg-background border-teal-500/35 shadow-2xs"
                        : "bg-muted/25 border-border/60 opacity-70"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={cn(
                            "p-2 rounded-xl shrink-0",
                            modeConfig.enabled
                              ? "bg-teal-600 text-white"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-foreground truncate">{label}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{desc}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={modeConfig.enabled}
                        onClick={() => handleToggleMode(key)}
                        className={cn(
                          "px-2.5 py-0.5 rounded-full text-[10px] font-semibold border transition-colors cursor-pointer shrink-0",
                          modeConfig.enabled
                            ? "bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/30"
                            : "bg-muted text-muted-foreground border-border"
                        )}
                      >
                        {modeConfig.enabled ? "On" : "Off"}
                      </button>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Visit Fee (BDT)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                          ৳
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={50}
                          disabled={!modeConfig.enabled}
                          value={modeConfig.fee}
                          onChange={(e) => handleModeFeeChange(key, e.target.value)}
                          className="w-full pl-7 pr-3 py-2 bg-card border border-input rounded-xl text-xs font-bold text-foreground disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-3 flex-wrap">
              <p className="text-[11px] text-muted-foreground">
                Changes sync immediately with the patient directory and booking modal.
              </p>
              <button
                type="button"
                onClick={handleSaveProfile}
                disabled={updateProfileMutation.isPending}
                className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {updateProfileMutation.isPending ? "Saving..." : "Save Profile, Schedule & Fees"}
              </button>
            </div>
          </section>
        </div>

        {/* Right Column: Live Patient Preview, Qualifications & Reviews */}
        <div className="lg:col-span-4 space-y-6">
          {/* Live Patient Booking Preview */}
          <div className="rounded-2xl border border-teal-500/25 bg-gradient-to-br from-teal-500/8 via-card to-sky-500/8 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" />
                Live Patient Preview
              </span>
              <span className="text-[11px] font-semibold text-foreground">
                From ৳{startingFee.toLocaleString()}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl overflow-hidden bg-teal-600 text-white flex items-center justify-center font-bold text-sm shrink-0 border border-teal-500/30">
                {displayImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={displayImage}
                    alt={`${displayName} preview`}
                    className="w-full h-full object-cover object-[50%_20%]"
                  />
                ) : (
                  <span>{displayName.replace("Dr. ", "")[0] || "D"}</span>
                )}
              </div>
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-bold text-foreground truncate">{displayName}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {specialization || "Clinical Psychologist"}
                  {hospitalAffiliation ? ` • ${hospitalAffiliation}` : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <span className="px-2 py-0.5 rounded-lg bg-background/80 border border-border text-[11px] text-foreground font-medium">
                {dutyStartTime} – {dutyEndTime}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-background/80 border border-border text-[11px] text-muted-foreground">
                Off: {weeklyOffDays.length > 0 ? weeklyOffDays.map((d) => d.slice(0, 3)).join(", ") : "None"}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-border/60">
              {MODE_META.map(({ key, label }) => {
                const cfg = consultationModes[key];
                return (
                  <div
                    key={key}
                    className={cn(
                      "rounded-lg px-2 py-1.5 text-center border",
                      cfg.enabled
                        ? "bg-background/90 border-border text-foreground"
                        : "bg-muted/30 border-border/40 text-muted-foreground/50 line-through"
                    )}
                  >
                    <p className="text-[10px] font-medium truncate">{label.split(" ")[0]}</p>
                    <p className="text-[11px] font-bold tabular-nums">
                      {cfg.enabled ? `৳${cfg.fee}` : "Off"}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Qualifications */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
            <h3 className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-1.5">
              <Award className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Qualifications &amp; Degrees
            </h3>

            {profile?.qualifications?.length > 0 ? (
              <div className="space-y-2">
                {(profile.qualifications as DoctorQualification[]).map((q) => (
                  <div key={q.id} className="p-3 bg-muted/40 border border-border/80 rounded-xl text-xs">
                    <span className="font-bold text-foreground block">{q.degree}</span>
                    <span className="text-muted-foreground">
                      {q.institution} ({q.year})
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No qualifications recorded yet.</p>
            )}

            <div className="pt-3 border-t border-border/60 space-y-2">
              <input
                type="text"
                placeholder="Degree (e.g. Ph.D., Psy.D., MBBS)"
                value={degree}
                onChange={(e) => setDegree(e.target.value)}
                className="w-full px-3 py-2 bg-background border border-input rounded-xl text-xs text-foreground placeholder:text-muted-foreground"
              />
              <input
                type="text"
                placeholder="Institution / University"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                className="w-full px-3 py-2 bg-background border border-input rounded-xl text-xs text-foreground placeholder:text-muted-foreground"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  placeholder="Year"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="w-24 px-3 py-2 bg-background border border-input rounded-xl text-xs text-foreground"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!degree || !institution) {
                      toast.error("Enter degree and institution");
                      return;
                    }
                    addQualMutation.mutate({ degree, institution, year });
                  }}
                  disabled={addQualMutation.isPending}
                  className="flex-1 px-3 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  Add Degree
                </button>
              </div>
            </div>
          </div>

          {/* Patient Reviews */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-1.5">
                <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                Patient Reviews ({reviews.length})
              </h3>
              {averageRating && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                  {averageRating} ★
                </span>
              )}
            </div>

            {reviews.length === 0 ? (
              <p className="text-xs text-muted-foreground">No patient reviews yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {reviews.map((r) => (
                  <div key={r.id} className="p-3 bg-muted/35 border border-border/80 rounded-xl text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">{r.patientName}</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-500 font-semibold">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {r.rating}
                      </span>
                    </div>
                    <p className="text-muted-foreground leading-relaxed">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Patient View Shortcut */}
          <Link
            href="/patient"
            className="w-full px-4 py-2.5 bg-card hover:bg-muted/60 text-foreground border border-border rounded-xl text-xs font-semibold shadow-2xs transition-colors inline-flex items-center justify-center gap-2"
          >
            <User className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            Switch to Patient Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
