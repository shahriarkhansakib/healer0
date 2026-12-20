"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  Search,
  Stethoscope,
  ShieldCheck,
  Star,
  MapPin,
  Clock,
  CalendarOff,
  History,
  MessageSquare,
  ArrowUpDown,
  Filter,
  Sparkles,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { DoctorProfileData } from "@/components/features/doctors/doctor-profile-dialog";
import {
  usePsychologistFilterStore,
  PsychologistSortOption,
} from "@/hooks/use-psychologist-filter-store";
import { format } from "date-fns";

interface PsychologistDirectoryPanelProps {
  onSelectDoctor: (doctor: DoctorProfileData) => void;
  onBookDoctor: (doctorId: string) => void;
  isReadOnlyDemo?: boolean;
}

const SORT_LABELS: Record<PsychologistSortOption, string> = {
  visited: "Previously Visited First",
  rating: "Top Rated",
  experience: "Most Experienced",
  fee: "Lowest Visit Fee",
  available: "Available Today First",
  name: "Name (A–Z)",
};

export function PsychologistDirectoryPanel({
  onSelectDoctor,
  onBookDoctor,
  isReadOnlyDemo = false,
}: PsychologistDirectoryPanelProps) {
  const {
    searchQuery,
    specialization,
    availableToday,
    sortBy,
    setSearchQuery,
    setSpecialization,
    setAvailableToday,
    setSortBy,
    reset,
  } = usePsychologistFilterStore();

  const { data: doctors = [], isLoading: loadingDoctors } = useQuery<DoctorProfileData[]>({
    queryKey: ["doctors", "directory", searchQuery, specialization, availableToday, sortBy],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.append("search", searchQuery.trim());
      if (specialization && specialization !== "all") {
        params.append("specialization", specialization);
      }
      if (availableToday) params.append("availableToday", "true");
      params.append("sort", sortBy);
      const res = await apiFetch<{ data: DoctorProfileData[] } | DoctorProfileData[]>(
        `/doctors/directory?${params.toString()}`
      );
      if (Array.isArray(res)) return res;
      if (res && Array.isArray(res.data)) return res.data;
      return [];
    },
  });

  const { data: specializations = [] } = useQuery<string[]>({
    queryKey: ["doctors", "specializations"],
    queryFn: async () => {
      const res = await apiFetch<{ data: string[] } | string[]>("/doctors/specializations");
      if (Array.isArray(res)) return res;
      if (res && Array.isArray(res.data)) return res.data;
      return [];
    },
  });

  const visitedDoctors = useMemo(
    () => doctors.filter((d) => d.previouslyVisited),
    [doctors]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 || specialization !== "all" || availableToday;

  return (
    <div className="space-y-6">
      {/* Search, Sort & Filter Toolbar */}
      <Card className="p-4 sm:p-5 rounded-2xl border-border/80 bg-card/90 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search psychologists by name, specialization, clinic, or expertise..."
              className="pl-10 h-10 bg-background/80 border-border rounded-xl text-sm"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            {/* Expertise / Specialization Dropdown */}
            <div className="relative flex items-center min-w-[190px] flex-1 sm:flex-initial">
              <Filter className="w-3.5 h-3.5 text-muted-foreground absolute left-3 pointer-events-none" />
              <select
                aria-label="Filter by expertise"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                className="w-full h-10 pl-9 pr-8 rounded-xl border border-border bg-background/80 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
              >
                <option value="all">Expertise: All ({doctors.length})</option>
                {specializations.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort Dropdown */}
            <div className="relative flex items-center min-w-[200px] flex-1 sm:flex-initial">
              <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground absolute left-3 pointer-events-none" />
              <select
                aria-label="Sort psychologists"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as PsychologistSortOption)}
                className="w-full h-10 pl-9 pr-8 rounded-xl border border-border bg-background/80 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
              >
                {(Object.keys(SORT_LABELS) as PsychologistSortOption[]).map((key) => (
                  <option key={key} value={key}>
                    Sort: {SORT_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <Button
              type="button"
              variant={availableToday ? "default" : "outline"}
              size="sm"
              onClick={() => setAvailableToday(!availableToday)}
              className={cn(
                "h-10 px-3.5 rounded-xl text-xs font-semibold gap-1.5 shrink-0 cursor-pointer",
                availableToday && "bg-teal-600 hover:bg-teal-700 text-white border-teal-600"
              )}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Available Today
            </Button>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={reset}
                className="h-10 px-3 rounded-xl text-xs text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
              >
                Reset
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Previously Visited Quick Strip (when sortBy === 'visited' and history exists) */}
      {!loadingDoctors && visitedDoctors.length > 0 && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-teal-500/8 border border-teal-500/20 text-xs">
          <div className="flex items-center gap-2 text-teal-700 dark:text-teal-300 font-medium">
            <History className="w-4 h-4 shrink-0" />
            <span>
              You have previously consulted with{" "}
              <strong>{visitedDoctors.length}</strong>{" "}
              {visitedDoctors.length === 1 ? "psychologist" : "psychologists"} — highlighted in your directory below.
            </span>
          </div>
        </div>
      )}

      {/* Directory Grid */}
      {loadingDoctors ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Card
              key={idx}
              className="p-5 rounded-2xl border-border/70 bg-card min-h-[256px] flex flex-col justify-between animate-pulse"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-muted shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-muted" />
                  <div className="h-3 w-1/2 rounded bg-muted" />
                </div>
              </div>
              <div className="space-y-2 my-4">
                <div className="h-3 w-full rounded bg-muted" />
                <div className="h-3 w-5/6 rounded bg-muted" />
              </div>
              <div className="h-9 w-full rounded-xl bg-muted" />
            </Card>
          ))}
        </div>
      ) : doctors.length === 0 ? (
        <Card className="p-10 text-center rounded-2xl border-dashed border-border bg-card/60 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-muted/60 text-muted-foreground flex items-center justify-center mx-auto">
            <Stethoscope className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="font-semibold text-base text-foreground">
              No verified psychologists match your filters
            </h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Try clearing your search query or switching off the &ldquo;Available Today&rdquo; filter to see all available clinicians.
            </p>
          </div>
          {hasActiveFilters && (
            <Button type="button" variant="outline" size="sm" onClick={reset} className="text-xs">
              Clear All Filters
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {doctors.map((doc) => {
            const initials =
              doc.name
                .replace(/^Dr\.\s*/i, "")
                .trim()
                .slice(0, 2)
                .toUpperCase() || "DR";

            return (
              <Card
                key={doc.profileId}
                role="button"
                tabIndex={0}
                onClick={() => onSelectDoctor(doc)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectDoctor(doc);
                  }
                }}
                className={cn(
                  "group relative overflow-hidden p-0 rounded-2xl border bg-card transition-all duration-200 flex flex-col justify-between cursor-pointer text-left min-h-[420px] sm:min-h-[450px]",
                  "hover:border-teal-500/50 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  doc.previouslyVisited
                    ? "border-teal-500/35 ring-1 ring-teal-500/10"
                    : "border-border/80"
                )}
              >
                {/* Portrait Photo Section (~80% of card height) */}
                <div className="relative flex-1 min-h-[310px] sm:min-h-[340px] w-full overflow-hidden bg-gradient-to-br from-teal-900/20 via-primary/10 to-slate-900/30">
                  {doc.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={doc.image}
                      alt={doc.name}
                      className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-teal-500/20 via-primary/10 to-sky-500/15">
                      <span className="text-5xl sm:text-6xl font-bold tracking-tight text-primary/70 select-none">
                        {initials}
                      </span>
                    </div>
                  )}

                  {/* Top Floating Badges */}
                  <div className="relative z-10 flex items-start justify-between gap-2 p-3.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md border shadow-xs",
                          doc.isAvailableToday
                            ? "bg-emerald-950/70 text-emerald-200 border-emerald-400/35"
                            : "bg-slate-950/70 text-slate-200 border-white/20"
                        )}
                      >
                        {doc.isAvailableToday ? (
                          <>
                            <Sparkles className="w-3 h-3 text-emerald-300" /> Available Today
                          </>
                        ) : (
                          <>
                            <CalendarOff className="w-3 h-3" /> Off {doc.offDay}
                          </>
                        )}
                      </span>
                      {doc.previouslyVisited && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-teal-950/75 text-teal-200 border border-teal-400/35 backdrop-blur-md shadow-xs">
                          <History className="w-3 h-3" />
                          Visited {doc.visitCount || 1}×
                          {doc.lastVisitedAt
                            ? ` (${format(new Date(doc.lastVisitedAt), "MMM d")})`
                            : ""}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/70 border border-amber-400/35 text-amber-300 text-xs font-bold shrink-0 backdrop-blur-md shadow-xs">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>{doc.averageRating.toFixed(1)}</span>
                    </div>
                  </div>

                  {/* Bottom Gradient Overlay with Identity & Metadata */}
                  <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/90 via-black/60 to-transparent pt-16 pb-3.5 px-4 space-y-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-bold text-base sm:text-lg text-white truncate drop-shadow-xs">
                          {doc.name}
                        </h3>
                        <ShieldCheck
                          className="w-4 h-4 text-teal-400 shrink-0"
                          aria-label="Verified Psychologist"
                        />
                      </div>
                      <p className="text-xs font-medium text-teal-200 truncate">
                        {doc.specialization}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {typeof doc.yearsOfExperience === "number" && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/15 text-white border border-white/20 backdrop-blur-xs">
                          {doc.yearsOfExperience}+ yrs exp
                        </span>
                      )}
                      {typeof doc.visitFee === "number" && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/30 text-teal-100 border border-teal-300/40 backdrop-blur-xs">
                          ৳{doc.visitFee.toLocaleString()} / visit
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/12 text-white/90 border border-white/15 backdrop-blur-xs">
                        <Clock className="w-3 h-3 shrink-0" />
                        {doc.dutyStartTime} – {doc.dutyEndTime}
                      </span>
                    </div>

                    {doc.hospitalAffiliation && (
                      <p className="text-[11px] text-white/80 flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 shrink-0 text-teal-300" />
                        <span className="truncate">{doc.hospitalAffiliation}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Compact Bottom Action Bar (~20% of card height) */}
                <div
                  className="p-3.5 bg-card border-t border-border/70 space-y-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <p className="text-[11px] text-muted-foreground line-clamp-1 leading-snug">
                    {doc.bio}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={isReadOnlyDemo}
                      onClick={() => onBookDoctor(doc.doctorId)}
                      className="flex-1 h-9 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white gap-1.5 cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5" /> Book Consultation
                    </Button>
                    <Link href={`/patient/messages?doctorId=${doc.doctorId}`}>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 px-3 rounded-xl text-xs gap-1.5 cursor-pointer"
                        title={`Chat with ${doc.name}`}
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-teal-500" />
                        Chat
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
