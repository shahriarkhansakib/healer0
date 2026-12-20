"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BookOpen,
  BotMessageSquare,
  Calendar,
  CalendarCheck2,
  Check,
  ClipboardCheck,
  FileLock2,
  FlaskConical,
  HeartHandshake,
  HeartPulse,
  Lock,
  MessageSquare,
  ShieldCheck,
  ShieldPlus,
  Stethoscope,
  Users,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { HealerLogo } from "@/components/layout/healer-logo";
import { useSession } from "@/lib/auth-client";
import { PsychologistsDirectorySection } from "@/components/features/landing/psychologists-directory-section";
import { RotatingHeroHeadline } from "@/components/features/landing/rotating-hero-headline";

function getUserRole(user: unknown): string | undefined {
  if (typeof user === "object" && user !== null && "role" in user) {
    const role = (user as { role?: unknown }).role;
    return typeof role === "string" ? role : undefined;
  }
  return undefined;
}

function getDashboardPath(role?: string): string {
  switch (role) {
    case "super_admin":
      return "/super-admin";
    case "admin":
      return "/admin";
    case "doctor":
      return "/doctor";
    case "researcher":
      return "/researcher";
    default:
      return "/patient";
  }
}

const CARE_JOURNEY_STEPS = [
  {
    step: "01",
    title: "Daily Mood & Screening",
    description: "Mood logs, private journals, and structured clinical check-ins.",
    icon: HeartPulse,
    iconStyle:
      "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/25",
  },
  {
    step: "02",
    title: "24/7 AI Counseling",
    description: "Immediate, empathetic, judgment-free conversational support.",
    icon: BotMessageSquare,
    iconStyle:
      "bg-teal-500/12 text-teal-700 border-teal-500/25 dark:bg-teal-400/15 dark:text-teal-300 dark:border-teal-400/25",
  },
  {
    step: "03",
    title: "Verified Psychologists",
    description: "Flexible Video, Chat, or Clinic sessions with licensed specialists.",
    icon: CalendarCheck2,
    iconStyle:
      "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/25",
  },
  {
    step: "04",
    title: "Privacy-First Research",
    description: "Anonymous study participation with granular consent.",
    icon: FileLock2,
    iconStyle:
      "bg-cyan-500/12 text-cyan-700 border-cyan-500/25 dark:bg-cyan-400/15 dark:text-cyan-300 dark:border-cyan-400/25",
  },
];

const ROLE_CARDS = [
  {
    kicker: "01 · CARE",
    title: "For Patients",
    subtitle: "Private care that adapts to your pace.",
    icon: HeartHandshake,
    accent:
      "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/25",
    points: [
      "Book Video, Chat, or Clinic consultations with transparent fees",
      "Message your psychologist directly and access digital prescriptions",
      "Track daily moods, private journals, and 24/7 AI counseling",
    ],
    ctaLabel: "Start as Patient",
    ctaHref: "/sign-up",
    featured: false,
  },
  {
    kicker: "02 · PRACTICE",
    title: "For Psychologists",
    subtitle: "A calm clinical console built for real schedules.",
    icon: Stethoscope,
    accent:
      "bg-teal-500/12 text-teal-700 border-teal-500/25 dark:bg-teal-400/15 dark:text-teal-300 dark:border-teal-400/25",
    points: [
      "Control weekly days, custom slots, personal leave, and per-mode fees",
      "Write structured session notes and issue verifiable prescriptions",
      "Verified clinician badge backed by credential review",
    ],
    ctaLabel: "Join as Psychologist",
    ctaHref: "/sign-up",
    featured: true,
  },
  {
    kicker: "03 · DISCOVERY",
    title: "For Researchers",
    subtitle: "Ethical mental health research at scale.",
    icon: FlaskConical,
    accent:
      "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/25",
    points: [
      "Create native screening instruments and consent-gated studies",
      "Recruit anonymized participants with strict privacy isolation",
      "Export clean longitudinal insights without exposing identity",
    ],
    ctaLabel: "Explore Research",
    ctaHref: "/sign-up",
    featured: false,
  },
];

const JOURNEY_STEPS = [
  {
    step: "01",
    title: "Browse verified profiles freely",
    description:
      "Explore licensed psychologists, specializations, schedules, and credentials right from this page—no account required.",
    icon: Stethoscope,
  },
  {
    step: "02",
    title: "Create your encrypted space",
    description:
      "Sign up in under a minute as a patient, psychologist, or researcher. Every record and consent stays strictly yours.",
    icon: Lock,
  },
  {
    step: "03",
    title: "Book & begin continuous care",
    description:
      "Reserve your preferred Video, Chat, or Clinic slot, message your clinician directly, and track progress between visits.",
    icon: Calendar,
  },
];

export default function LandingPage() {
  const { data: session } = useSession();

  const isSignedIn = Boolean(session?.user);
  const dashboardHref = getDashboardPath(getUserRole(session?.user));

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary/20">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 border-b border-border/60 bg-background/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
          <Link
            href="/"
            aria-label="Healer home"
            className="flex items-center hover:opacity-90 transition-opacity"
          >
            <HealerLogo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-1 p-1 rounded-full bg-card/70 border border-border/70 text-xs font-medium text-muted-foreground">
            <a
              href="#psychologists"
              className="px-3.5 py-1.5 rounded-full hover:bg-muted/80 hover:text-foreground transition-colors"
            >
              Psychologists
            </a>
            <a
              href="#care"
              className="px-3.5 py-1.5 rounded-full hover:bg-muted/80 hover:text-foreground transition-colors"
            >
              Care Tools
            </a>
            <a
              href="#roles"
              className="px-3.5 py-1.5 rounded-full hover:bg-muted/80 hover:text-foreground transition-colors"
            >
              For Teams
            </a>
            <a
              href="#how-it-works"
              className="px-3.5 py-1.5 rounded-full hover:bg-muted/80 hover:text-foreground transition-colors"
            >
              How It Works
            </a>
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <ThemeToggle />
            {isSignedIn ? (
              <Link href={dashboardHref}>
                <Button className="rounded-full h-9 sm:h-10 px-4 sm:px-5 text-xs sm:text-sm font-semibold gap-1.5 cursor-pointer shadow-xs">
                  <span className="hidden sm:inline">My Dashboard</span>
                  <span className="sm:hidden">Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            ) : (
              <>
                <Link
                  href="/sign-in"
                  className="text-xs sm:text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-2.5"
                >
                  Sign In
                </Link>
                <Link href="/sign-up">
                  <Button className="rounded-full h-9 sm:h-10 px-4 sm:px-5 text-xs sm:text-sm font-semibold gap-1.5 cursor-pointer shadow-xs">
                    Get Started
                    <ArrowRight className="w-3.5 h-3.5 hidden sm:inline" />
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden py-14 sm:py-20 lg:py-24">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[460px] bg-gradient-to-b from-primary/10 via-primary/4 to-transparent"
          />

          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left Column */}
              <div className="lg:col-span-7 space-y-6 sm:space-y-8">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs sm:text-sm font-medium shadow-2xs">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Verified Mental Healthcare &amp; Clinical Sanctuary</span>
                </div>

                <RotatingHeroHeadline
                  align="left"
                  className="text-4xl sm:text-5xl lg:text-6xl tracking-tight leading-[1.12]"
                />

                <p className="text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
                  Connect with board-verified psychologists, reflect with structured mood and
                  screening tools, and access private 24/7 AI counseling—all inside one calm,
                  encrypted clinical space.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <a href="#psychologists">
                    <Button
                      size="lg"
                      className="w-full sm:w-auto rounded-full h-12 px-7 text-sm sm:text-base font-semibold gap-2 cursor-pointer shadow-sm"
                    >
                      Browse Psychologists
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </a>
                  {isSignedIn ? (
                    <Link href={dashboardHref}>
                      <Button
                        variant="outline"
                        size="lg"
                        className="w-full sm:w-auto rounded-full h-12 px-7 text-sm sm:text-base font-medium cursor-pointer bg-card/60"
                      >
                        Go to My Dashboard
                      </Button>
                    </Link>
                  ) : (
                    <Link href="/sign-up">
                      <Button
                        variant="outline"
                        size="lg"
                        className="w-full sm:w-auto rounded-full h-12 px-7 text-sm sm:text-base font-medium cursor-pointer bg-card/60"
                      >
                        Create Private Account
                      </Button>
                    </Link>
                  )}
                </div>

                {/* Trust Pillars */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-border/70">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-foreground">100% Verified</p>
                    <p className="text-xs text-muted-foreground">Credentialed specialists</p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-foreground">Consent-First</p>
                    <p className="text-xs text-muted-foreground">Encrypted health records</p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-foreground">24/7 Support</p>
                    <p className="text-xs text-muted-foreground">Private AI sanctuary</p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-foreground">Video · Chat · Clinic</p>
                    <p className="text-xs text-muted-foreground">Flexible session modes</p>
                  </div>
                </div>
              </div>

              {/* Right Column: Structured Core Highlights Card (Preserved Custom Gradient & Shadow) */}
              <div className="lg:col-span-5 relative">
                {/* Theme-adaptive ambient background shadow/glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-3 rounded-[2rem] bg-gradient-to-br from-emerald-400/25 via-teal-300/15 to-sky-400/25 dark:from-emerald-500/25 dark:via-teal-400/15 dark:to-cyan-400/25 blur-2xl opacity-90 dark:opacity-80"
                />

                <div className="relative rounded-3xl border border-emerald-200/80 dark:border-emerald-400/25 ring-1 ring-white/80 dark:ring-emerald-300/10 bg-gradient-to-br from-emerald-50/95 via-white/95 to-sky-50/90 dark:from-emerald-950/90 dark:via-slate-900/95 dark:to-cyan-950/90 p-6 sm:p-7 shadow-[0_24px_60px_-15px_rgba(16,85,68,0.22),0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_28px_70px_-15px_rgba(0,0,0,0.75),0_0_40px_-10px_rgba(45,212,191,0.22)] space-y-5">
                  <div className="flex items-center justify-between gap-3 pb-4 border-b border-emerald-900/10 dark:border-emerald-300/15">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                        Core Highlights
                      </p>
                      <h2 className="text-lg font-bold tracking-tight text-foreground mt-0.5">
                        Four pillars of care
                      </h2>
                    </div>
                    <div className="w-10 h-10 rounded-2xl bg-primary/12 text-primary border border-primary/20 flex items-center justify-center shrink-0 shadow-xs">
                      <ShieldPlus className="w-5 h-5" />
                    </div>
                  </div>

                  <div className="relative space-y-3">
                    {/* Subtle vertical rail connecting the 4 highlight icons */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-[31px] top-7 bottom-7 w-px bg-gradient-to-b from-emerald-500/35 via-teal-500/25 to-cyan-500/35 dark:from-emerald-400/30 dark:via-teal-400/20 dark:to-cyan-400/30"
                    />
                    {CARE_JOURNEY_STEPS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={item.step}
                          className="group relative p-3.5 rounded-2xl border border-emerald-900/10 dark:border-emerald-200/10 bg-white/80 dark:bg-slate-950/50 backdrop-blur-sm shadow-xs dark:shadow-none flex items-center gap-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-500/35 dark:hover:border-emerald-400/35 hover:shadow-sm"
                        >
                          <div
                            className={`relative z-10 w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${item.iconStyle}`}
                          >
                            <Icon className="w-[18px] h-[18px]" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-sm font-semibold text-foreground tracking-tight">
                                {item.title}
                              </h3>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums bg-primary/10 text-primary border border-primary/15 shrink-0">
                                {item.step}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground leading-snug">
                              {item.description}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Registered Psychologists Directory Section */}
        <PsychologistsDirectorySection />

        {/* Care & Clinical Capabilities — Editorial Bento Grid */}
        <section id="care" className="py-16 sm:py-24 border-t border-border/60 bg-card/35">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-3">
                <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
                  <Activity className="w-4 h-4" />
                  Care &amp; Daily Tools
                </span>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
                  Meaningful support between every session
                </h2>
              </div>
              <p className="text-sm sm:text-base text-muted-foreground max-w-md leading-relaxed">
                Progress happens in the moments between appointments. Healer pairs calm self-care
                tools with real clinical oversight.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Bento 1: Wide Featured Card */}
              <div className="lg:col-span-7 rounded-3xl border border-border bg-card p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-2xs hover:border-primary/40 transition-colors">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 flex items-center justify-center">
                      <ClipboardCheck className="w-5 h-5" />
                    </div>
                    <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-muted text-muted-foreground">
                      Evidence-Aligned
                    </span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xl font-bold tracking-tight text-foreground">
                      Clinical Screenings, Mood Timeline &amp; Reflective Journaling
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed max-w-xl">
                      Complete structured self-assessments, log daily emotional patterns, and write
                      in an encrypted journal—giving you and your psychologist clear context before
                      every consultation.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-border/60">
                  {["Daily Mood Check-ins", "Structured Assessments", "Private Journal", "Guided Relaxation"].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="px-3 py-1 rounded-full text-xs font-medium bg-background border border-border/80 text-foreground/85"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>
              </div>

              {/* Bento 2: AI Counseling Highlight */}
              <div className="lg:col-span-5 rounded-3xl border border-teal-500/25 bg-gradient-to-br from-teal-500/10 via-card to-sky-500/8 p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-2xs">
                <div className="space-y-4">
                  <div className="w-11 h-11 rounded-2xl bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25 flex items-center justify-center">
                    <BotMessageSquare className="w-5 h-5" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xl font-bold tracking-tight text-foreground">
                      24/7 AI Counseling Sanctuary
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      When anxiety or late-night thoughts hit outside clinic hours, talk through
                      grounding exercises in a private, judgment-free conversational space.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Always available · Private by default
                </div>
              </div>

              {/* Bento 3: Direct Clinician Messaging */}
              <div className="lg:col-span-5 rounded-3xl border border-border bg-card p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-2xs hover:border-primary/40 transition-colors">
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/25 flex items-center justify-center">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold tracking-tight text-foreground">
                    Direct Clinician Messaging
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Follow up on prescriptions, clarify coping exercises, and stay connected with
                    your attending psychologist in a familiar, real-time inbox.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Video className="w-3.5 h-3.5 text-primary" /> Video
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5 text-primary" /> Chat
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5 text-primary" /> Session Notes
                  </span>
                </div>
              </div>

              {/* Bento 4: Granular Privacy Controls */}
              <div className="lg:col-span-7 rounded-3xl border border-border bg-card p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-2xs hover:border-primary/40 transition-colors">
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 flex items-center justify-center">
                    <Lock className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold tracking-tight text-foreground">
                    Granular Consent &amp; Role-Isolated Privacy
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed max-w-xl">
                    Every role operates in an isolated workspace. You decide what is shared with
                    your psychologist and whether to contribute anonymously to clinical research
                    studies—revocable at any time.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-foreground/80">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-primary" /> Strict role isolation
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-primary" /> Explicit study consent
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-primary" /> Anonymous community mode
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Ecosystem Roles Section */}
        <section id="roles" className="py-16 sm:py-24 border-t border-border/60">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
                <Users className="w-4 h-4" />
                One Platform, Three Dedicated Workspaces
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
                Purpose-built for patients, psychologists, and researchers
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {ROLE_CARDS.map((role) => {
                const Icon = role.icon;
                return (
                  <div
                    key={role.title}
                    className={
                      role.featured
                        ? "rounded-3xl border border-primary/40 bg-gradient-to-b from-primary/8 via-card to-card p-7 flex flex-col justify-between gap-6 shadow-sm"
                        : "rounded-3xl border border-border bg-card p-7 flex flex-col justify-between gap-6 shadow-2xs"
                    }
                  >
                    <div className="space-y-5">
                      <div className="flex items-center justify-between gap-3">
                        <div
                          className={`w-11 h-11 rounded-2xl border flex items-center justify-center ${role.accent}`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold tracking-wider uppercase text-muted-foreground">
                          {role.kicker}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <h3 className="text-xl font-bold tracking-tight text-foreground">
                          {role.title}
                        </h3>
                        <p className="text-xs text-muted-foreground">{role.subtitle}</p>
                      </div>

                      <ul className="space-y-2.5 pt-1">
                        {role.points.map((point) => (
                          <li
                            key={point}
                            className="flex items-start gap-2.5 text-xs sm:text-sm text-muted-foreground leading-snug"
                          >
                            <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-4 border-t border-border/60">
                      <Link
                        href={isSignedIn ? dashboardHref : role.ctaHref}
                        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-primary hover:underline"
                      >
                        {isSignedIn ? "Open Dashboard" : role.ctaLabel}
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works — Connected 3-Step Journey */}
        <section id="how-it-works" className="py-16 sm:py-24 border-t border-border/60 bg-card/35">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
                <Calendar className="w-4 h-4" />
                How It Works
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
                From discovery to guided care in minutes
              </h2>
            </div>

            <div className="relative grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Connecting line on desktop */}
              <div
                aria-hidden="true"
                className="hidden md:block pointer-events-none absolute top-11 left-[16%] right-[16%] h-px bg-gradient-to-r from-primary/20 via-primary/45 to-primary/20"
              />

              {JOURNEY_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="relative rounded-3xl border border-border bg-card p-6 sm:p-7 space-y-4 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-primary/12 text-primary border border-primary/25 flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold uppercase tracking-widest text-primary">
                        Step {item.step}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold tracking-tight text-foreground">
                      {item.title}
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Closing CTA Banner */}
        <section className="py-16 sm:py-24 border-t border-border/60">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="relative">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 rounded-[2.2rem] bg-gradient-to-r from-emerald-400/20 via-teal-300/15 to-sky-400/20 dark:from-emerald-500/20 dark:via-teal-400/15 dark:to-cyan-400/20 blur-2xl"
              />
              <div className="relative rounded-3xl border border-emerald-200/80 dark:border-emerald-400/25 bg-gradient-to-br from-emerald-50/95 via-white/95 to-sky-50/90 dark:from-emerald-950/90 dark:via-slate-900/95 dark:to-cyan-950/90 p-8 sm:p-14 text-center space-y-6 shadow-md">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/12 border border-primary/20 text-primary text-xs font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Private · Encrypted · Verified Clinicians
                </span>
                <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground max-w-2xl mx-auto">
                  Care that feels calm from your very first visit
                </h2>
                <p className="text-sm sm:text-base text-muted-foreground max-w-xl mx-auto leading-relaxed">
                  Review our verified psychologists openly without signing in, or create your
                  private Healer account to book a consultation and start daily self-care.
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <a href="#psychologists" className="w-full sm:w-auto">
                    <Button
                      size="lg"
                      variant="outline"
                      className="w-full sm:w-auto rounded-full h-12 px-7 text-sm sm:text-base font-medium cursor-pointer bg-background/80"
                    >
                      Browse Psychologists
                    </Button>
                  </a>
                  <Link href={isSignedIn ? dashboardHref : "/sign-up"} className="w-full sm:w-auto">
                    <Button
                      size="lg"
                      className="w-full sm:w-auto rounded-full h-12 px-7 text-sm sm:text-base font-semibold gap-2 cursor-pointer shadow-sm"
                    >
                      {isSignedIn ? "Open My Dashboard" : "Create Private Account"}
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/70 py-12 bg-card/30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-2 max-w-sm">
            <HealerLogo size="sm" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              A unified, consent-first mental healthcare sanctuary connecting patients, verified
              psychologists, and clinical researchers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-7 gap-y-3 text-xs sm:text-sm text-muted-foreground">
            <a href="#psychologists" className="hover:text-foreground transition-colors">
              Psychologists
            </a>
            <a href="#care" className="hover:text-foreground transition-colors">
              Care Tools
            </a>
            <a href="#roles" className="hover:text-foreground transition-colors">
              For Teams
            </a>
            <a href="#how-it-works" className="hover:text-foreground transition-colors">
              How It Works
            </a>
            <Link href="/sign-in" className="hover:text-foreground transition-colors">
              Sign In
            </Link>
            <Link href="/sign-up" className="font-semibold text-primary hover:underline">
              Get Started
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
