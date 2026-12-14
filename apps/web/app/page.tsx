"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { ArrowRight, Heart, Shield, Users } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { HealerLogo } from "@/components/layout/healer-logo";
import { useSession } from "@/lib/auth-client";

const words = ["Peace", "Clarity", "Support", "Healing", "Connection"];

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

export default function LandingPage() {
  const [index, setIndex] = useState(0);
  const { data: session } = useSession();

  const isSignedIn = Boolean(session?.user);
  const dashboardHref = getDashboardPath(getUserRole(session?.user));

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % words.length);
    }, 2500);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-background relative overflow-x-hidden">
      {/* Background Mesh Gradient Simulation */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-secondary/30 blur-[120px] pointer-events-none" />

      {/* Navigation */}
      <header className="absolute top-0 w-full z-50 px-4 sm:px-6 lg:px-12 py-4 sm:py-6 flex justify-between items-center">
        <Link href="/" aria-label="Healer home" className="flex items-center hover:opacity-90 transition-opacity">
          <HealerLogo size="md" />
        </Link>
        <nav className="flex items-center gap-2.5 sm:gap-4 min-h-9 sm:min-h-10">
          <ThemeToggle />
          {isSignedIn ? (
            <Link href={dashboardHref}>
              <Button className="rounded-full shadow-lg shadow-primary/20 h-9 sm:h-10 px-4 sm:px-6 text-xs sm:text-sm font-semibold gap-1.5 cursor-pointer">
                <span className="hidden sm:inline">My Dashboard</span>
                <span className="sm:hidden">Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          ) : (
            <>
              <Link href="/sign-in" className="text-xs sm:text-sm font-medium hover:text-primary transition-colors">
                Sign In
              </Link>
              <Link href="/sign-up">
                <Button className="rounded-full shadow-lg shadow-primary/20 h-9 sm:h-10 px-4 sm:px-6 text-xs sm:text-sm font-semibold cursor-pointer">
                  Get Started
                </Button>
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="relative z-10 pt-24 sm:pt-32 lg:pt-48 pb-16 sm:pb-24 px-4 sm:px-6 lg:px-12 flex flex-col items-center text-center">
        {/* Hero Section */}
        <div className="max-w-4xl flex flex-col items-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/5 border border-primary/10 text-primary text-xs sm:text-sm font-medium mb-6 sm:mb-8">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
            </span>
            <span>Now open for clinical research groups</span>
          </div>

          <h1 className="text-3xl sm:text-5xl md:text-7xl font-bold tracking-tighter text-foreground leading-[1.15] mb-6 sm:mb-8 flex flex-col items-center text-center">
            <span>Find your path to</span>
            <span className="relative flex justify-center w-full text-primary">
              <span className="invisible select-none" aria-hidden="true">
                Connection
              </span>
              <motion.span
                key={index}
                initial={{ opacity: 0, y: 20, filter: "blur(8px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -20, filter: "blur(8px)" }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className="absolute inset-x-0 text-center"
              >
                {words[index]}
              </motion.span>
            </span>
          </h1>

          <p className="text-sm sm:text-lg md:text-xl text-muted-foreground max-w-2xl mb-8 sm:mb-12 leading-relaxed px-2 sm:px-0">
            A unified, secure, and profoundly human platform connecting patients, therapists, and clinical researchers in a safe digital space.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 w-full sm:w-auto min-h-12 sm:min-h-14">
            {isSignedIn ? (
              <Link href={dashboardHref} className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto rounded-full shadow-xl shadow-primary/20 h-12 sm:h-14 px-6 sm:px-8 text-base sm:text-lg font-semibold gap-2 cursor-pointer">
                  My Dashboard <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/sign-up" className="w-full sm:w-auto">
                  <Button size="lg" className="w-full sm:w-auto rounded-full shadow-xl shadow-primary/20 h-12 sm:h-14 px-6 sm:px-8 text-base sm:text-lg font-semibold gap-2 cursor-pointer">
                    Get Started <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
                  </Button>
                </Link>
                <Link href="/sign-in" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto rounded-full bg-background/80 backdrop-blur-md h-12 sm:h-14 px-6 sm:px-8 text-base sm:text-lg font-medium border-border/50 cursor-pointer">
                    Sign In
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6 mt-16 sm:mt-24 md:mt-32 max-w-6xl w-full text-left">
          <div className="p-6 sm:p-8 rounded-3xl bg-card/60 backdrop-blur-xl border border-border/50 shadow-sm transition-all hover:shadow-md">
            <Heart className="w-8 h-8 sm:w-10 sm:h-10 text-primary mb-4 sm:mb-6" />
            <h3 className="text-xl sm:text-2xl font-bold tracking-tight mb-2 sm:mb-3">For Patients</h3>
            <p className="text-muted-foreground text-sm sm:text-base leading-relaxed">
              Securely access your records, book therapy sessions, and join anonymized support groups from a single, calming interface.
            </p>
          </div>
          <div className="p-6 sm:p-8 rounded-3xl bg-card/60 backdrop-blur-xl border border-border/50 shadow-sm transition-all hover:shadow-md">
            <Shield className="w-8 h-8 sm:w-10 sm:h-10 text-primary mb-4 sm:mb-6" />
            <h3 className="text-xl sm:text-2xl font-bold tracking-tight mb-2 sm:mb-3">For Practitioners</h3>
            <p className="text-muted-foreground text-sm sm:text-base leading-relaxed">
              Manage your private practice with end-to-end encryption. Seamlessly transition between global care and your private clinic workspace.
            </p>
          </div>
          <div className="p-6 sm:p-8 rounded-3xl bg-primary text-primary-foreground shadow-xl shadow-primary/10 transition-all hover:-translate-y-1">
            <Users className="w-8 h-8 sm:w-10 sm:h-10 mb-4 sm:mb-6 opacity-90" />
            <h3 className="text-xl sm:text-2xl font-bold tracking-tight mb-2 sm:mb-3">For Researchers</h3>
            <p className="opacity-90 text-sm sm:text-base leading-relaxed">
              Build isolated research groups, recruit anonymous participants, and conduct clinical studies with absolute privacy and compliance.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
