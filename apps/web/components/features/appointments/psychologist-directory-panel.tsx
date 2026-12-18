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
              placeholder="Search psychologists by name, specialization, clinic, or focus area..."
              className="pl-10 h-10 bg-background/80 border-border rounded-xl text-sm"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            {/* Focus / Specialization Dropdown */}
            <div className="relative flex items-center min-w-[190px] flex-1 sm:flex-initial">
              <Filter className="w-3.5 h-3.5 text-muted-foreground absolute left-3 pointer-events-none" />
              <select
                aria-label="Filter by focus area"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                className="w-full h-10 pl-9 pr-8 rounded-xl border border-border bg-background/80 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
              >
                <option value="all">Focus: All ({doctors.length})</option>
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
                  "group p-5 rounded-2xl border bg-card transition-all duration-200 flex flex-col justify-between gap-4 cursor-pointer text-left min-h-[256px]",
                  "hover:border-teal-500/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  doc.previouslyVisited
                    ? "border-teal-500/35 ring-1 ring-teal-500/10"
                    : "border-border/80"
                )}
              >
                <div className="space-y-3.5">
                  {/* Top Row: Avatar + Name + Rating */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-bold text-sm shrink-0 group-hover:scale-105 transition-transform">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-bold text-sm sm:text-base text-foreground truncate group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                            {doc.name}
                          </h3>
                          <ShieldCheck
                            className="w-4 h-4 text-teal-500 shrink-0"
                            aria-label="Verified Psychologist"
                          />
                        </div>
                        <p className="text-xs font-medium text-primary truncate">
                          {doc.specialization}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold shrink-0">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      <span>{doc.averageRating.toFixed(1)}</span>
                    </div>
                  </div>

                  {/* Badges Row */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {doc.previouslyVisited && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-500/12 text-teal-700 dark:text-teal-300 border border-teal-500/25">
                        <History className="w-3 h-3" />
                        Visited {doc.visitCount || 1}×
                        {doc.lastVisitedAt
                          ? ` (${format(new Date(doc.lastVisitedAt), "MMM d")})`
                          : ""}
                      </span>
                    )}
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border",
                        doc.isAvailableToday
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                          : "bg-muted text-muted-foreground border-border"
                      )}
                    >
                      {doc.isAvailableToday ? (
                        <>
                          <Sparkles className="w-3 h-3" /> Available Today
                        </>
                      ) : (
                        <>
                          <CalendarOff className="w-3 h-3" /> Off {doc.offDay}
                        </>
                      )}
                    </span>
                    {typeof doc.yearsOfExperience === "number" && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-muted/60 text-muted-foreground border border-border">
                        {doc.yearsOfExperience}+ yrs exp
                      </span>
                    )}
                    {typeof doc.visitFee === "number" && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                        ৳{doc.visitFee.toLocaleString()} / visit
                      </span>
                    )}
                  </div>

                  {/* Bio */}
                  <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                    {doc.bio}
                  </p>

                  {/* Meta Row */}
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground pt-1">
                    <span className="inline-flex items-center gap-1 truncate">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      {doc.dutyStartTime} – {doc.dutyEndTime}
                    </span>
                    {doc.hospitalAffiliation && (
                      <span className="inline-flex items-center gap-1 truncate max-w-[55%]">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{doc.hospitalAffiliation}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div
                  className="flex items-center gap-2 pt-3 border-t border-border/60"
                  onClick={(e) => e.stopPropagation()}
                >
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
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
