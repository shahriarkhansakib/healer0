"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarOff,
  Clock,
  GraduationCap,
  MapPin,
  Search,
  ShieldCheck,
  Star,
  Stethoscope,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { DoctorProfileData } from "@/components/features/doctors/doctor-profile-dialog";

function getInitials(name: string): string {
  return (
    name
      .replace(/^Dr\.\s*/i, "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] || "")
      .join("")
      .toUpperCase() || "DR"
  );
}

export function PsychologistsDirectorySection() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSpecialization, setSelectedSpecialization] = useState<string>("all");
  const [onlyAvailableToday, setOnlyAvailableToday] = useState(false);

  const {
    data: doctors = [],
    isLoading,
    isError,
  } = useQuery<DoctorProfileData[]>({
    queryKey: ["public-doctors-directory"],
    queryFn: async () => {
      const res = await apiFetch<{ data: DoctorProfileData[] } | DoctorProfileData[]>(
        "/doctors/directory"
      );
      if (Array.isArray(res)) return res;
      if (res && Array.isArray(res.data)) return res.data;
      return [];
    },
  });

  const specializations = useMemo(() => {
    const set = new Set<string>();
    doctors.forEach((doc: DoctorProfileData) => {
      if (doc.specialization) {
        set.add(doc.specialization.trim());
      }
    });
    return Array.from(set);
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    return doctors.filter((doc: DoctorProfileData) => {
      if (onlyAvailableToday && !doc.isAvailableToday) return false;
      if (
        selectedSpecialization !== "all" &&
        doc.specialization.toLowerCase() !== selectedSpecialization.toLowerCase()
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchesName = doc.name.toLowerCase().includes(q);
        const matchesSpec = doc.specialization.toLowerCase().includes(q);
        const matchesClinic = doc.hospitalAffiliation?.toLowerCase().includes(q) ?? false;
        const matchesBio = doc.bio.toLowerCase().includes(q);
        if (!matchesName && !matchesSpec && !matchesClinic && !matchesBio) {
          return false;
        }
      }
      return true;
    });
  }, [doctors, onlyAvailableToday, selectedSpecialization, searchQuery]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 || selectedSpecialization !== "all" || onlyAvailableToday;

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedSpecialization("all");
    setOnlyAvailableToday(false);
  };

  return (
    <section id="psychologists" className="py-16 sm:py-24 border-t border-border/60">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
              <Stethoscope className="w-4 h-4" />
              Registered Specialists
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Meet our verified psychologists
            </h2>
            <p className="text-base text-muted-foreground leading-relaxed">
              Every clinician on Healer is credential-verified. Browse all registered psychologists,
              explore their clinical focus, and open any profile to view qualifications and book.
            </p>
          </div>

          {!isLoading && !isError && (
            <div className="text-sm text-muted-foreground font-medium shrink-0">
              Showing{" "}
              <span className="text-foreground font-semibold">{filteredDoctors.length}</span> of{" "}
              <span className="text-foreground font-semibold">{doctors.length}</span>{" "}
              {doctors.length === 1 ? "psychologist" : "psychologists"}
            </div>
          )}
        </div>

        {/* Search & Filter Controls */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, specialization, or clinic..."
                className="pl-10 h-11 rounded-xl bg-card border-border text-sm"
                aria-label="Search registered psychologists"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlyAvailableToday((prev) => !prev)}
              className={cn(
                "h-11 px-4 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer",
                onlyAvailableToday
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground border-border hover:bg-muted/60"
              )}
            >
              <span
                className={cn(
                  "w-2 h-2 rounded-full",
                  onlyAvailableToday ? "bg-primary-foreground" : "bg-emerald-500"
                )}
              />
              On Duty Today
            </button>
          </div>

          {specializations.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedSpecialization("all")}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                  selectedSpecialization === "all"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-muted-foreground border-border hover:text-foreground"
                )}
              >
                All Specializations
              </button>
              {specializations.map((spec) => (
                <button
                  key={spec}
                  type="button"
                  onClick={() => setSelectedSpecialization(spec)}
                  className={cn(
                    "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                    selectedSpecialization === spec
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border hover:text-foreground"
                  )}
                >
                  {spec}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Directory Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-3xl border border-border bg-card p-6 space-y-4 h-64"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-muted shrink-0" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-36 rounded bg-muted" />
                    <div className="h-3 w-28 rounded bg-muted" />
                  </div>
                </div>
                <div className="space-y-2 pt-2">
                  <div className="h-3 w-full rounded bg-muted" />
                  <div className="h-3 w-4/5 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="rounded-3xl border border-border bg-card p-10 text-center space-y-2">
            <p className="text-base font-semibold text-foreground">
              Unable to load psychologists right now
            </p>
            <p className="text-sm text-muted-foreground">
              Please refresh the page or sign in to view the full specialist directory.
            </p>
          </div>
        ) : filteredDoctors.length === 0 ? (
          <div className="rounded-3xl border border-border bg-card p-10 text-center space-y-3">
            <p className="text-base font-semibold text-foreground">
              No psychologists match your current filters
            </p>
            <p className="text-sm text-muted-foreground">
              {hasActiveFilters
                ? "Try clearing your search or selecting another specialization."
                : "Registered psychologists will appear here once verified."}
            </p>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetFilters}
                className="rounded-full mt-2 cursor-pointer"
              >
                Reset Filters
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredDoctors.map((doctor: DoctorProfileData) => {
              const topQualification =
                Array.isArray(doctor.qualifications) && doctor.qualifications.length > 0
                  ? doctor.qualifications[0]
                  : null;

              return (
                <Link
                  key={doctor.profileId}
                  href={`/psychologists/${encodeURIComponent(doctor.profileId)}`}
                  className="group relative overflow-hidden rounded-3xl border border-border bg-card flex flex-col justify-between min-h-[420px] sm:min-h-[450px] transition-all duration-200 hover:border-primary/50 shadow-2xs hover:shadow-lg"
                >
                  {/* Portrait Photo Section (~80% of card height) */}
                  <div className="relative flex-1 min-h-[310px] sm:min-h-[340px] w-full overflow-hidden bg-gradient-to-br from-teal-900/20 via-primary/10 to-slate-900/30">
                    {doctor.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={doctor.image}
                        alt={doctor.name}
                        className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-teal-500/20 via-primary/10 to-sky-500/15">
                        <span className="text-5xl sm:text-6xl font-bold tracking-tight text-primary/70 select-none">
                          {getInitials(doctor.name)}
                        </span>
                      </div>
                    )}

                    {/* Top Floating Status & Rating Pills */}
                    <div className="relative z-10 flex items-start justify-between gap-2 p-4">
                      {doctor.isAvailableToday ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/70 border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold backdrop-blur-md shadow-xs">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          On Duty
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/70 border border-white/20 text-slate-200 text-[11px] font-semibold backdrop-blur-md shadow-xs">
                          <CalendarOff className="w-3 h-3" />
                          Off {doctor.offDay}
                        </span>
                      )}

                      <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/70 border border-amber-400/35 text-amber-300 text-xs font-bold shrink-0 backdrop-blur-md shadow-xs">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{doctor.averageRating}</span>
                      </div>
                    </div>

                    {/* Bottom Gradient Scrim with Name, Specialty, Clinic & Hours */}
                    <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/90 via-black/60 to-transparent pt-16 pb-4 px-5 space-y-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-base sm:text-lg font-bold text-white truncate drop-shadow-xs">
                            {doctor.name}
                          </h3>
                          <ShieldCheck
                            className="w-4 h-4 text-teal-400 shrink-0"
                            aria-label="Verified Clinician"
                          />
                        </div>
                        <p className="text-xs font-medium text-teal-200 truncate">
                          {doctor.specialization}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap text-[11px] text-white/85">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/12 border border-white/15 backdrop-blur-xs">
                          <Clock className="w-3 h-3 shrink-0 text-teal-300" />
                          {doctor.dutyStartTime} – {doctor.dutyEndTime}
                        </span>
                        {doctor.hospitalAffiliation && (
                          <span className="inline-flex items-center gap-1 truncate max-w-[60%]">
                            <MapPin className="w-3 h-3 shrink-0 text-teal-300" />
                            <span className="truncate">{doctor.hospitalAffiliation}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Compact Footer (~20% of card height) */}
                  <div className="px-5 py-3.5 bg-card border-t border-border/70 space-y-2">
                    <p className="text-xs text-muted-foreground leading-snug line-clamp-1">
                      {doctor.bio}
                    </p>
                    <div className="flex items-center justify-between gap-3">
                      {topQualification ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground truncate">
                          <GraduationCap className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span className="truncate">{topQualification.degree}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {doctor.reviewCount} {doctor.reviewCount === 1 ? "review" : "reviews"}
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary shrink-0">
                        View Profile
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
