"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
}

/**
 * Single-click light/dark theme toggle with zero layout shift.
 * Defaults to dark mode via ThemeProvider and persists user preference.
 */
export function ThemeToggle({ className, showLabel = false }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted ? resolvedTheme !== "light" : true;

  const handleToggle = () => {
    setTheme(isDark ? "light" : "dark");
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg border border-border/70 bg-secondary/60 text-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer shrink-0",
        showLabel ? "h-9 px-3 text-xs font-medium" : "w-9 h-9",
        className
      )}
    >
      <span className={cn("inline-flex items-center justify-center transition-opacity", !mounted && "opacity-0")}>
        {isDark ? (
          <Sun className="w-4 h-4 text-amber-400" />
        ) : (
          <Moon className="w-4 h-4 text-primary" />
        )}
      </span>
      {showLabel && (
        <span className={cn("transition-opacity", !mounted && "opacity-0")}>
          {isDark ? "Light" : "Dark"}
        </span>
      )}
    </button>
  );
}

interface ThemeSelectorProps {
  className?: string;
}

/**
 * Segmented Light / Dark selector for Settings pages.
 */
export function ThemeSelector({ className }: ThemeSelectorProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const current = mounted ? (resolvedTheme === "light" ? "light" : "dark") : "dark";

  return (
    <div
      className={cn(
        "inline-flex items-center p-1 rounded-xl bg-muted border border-border gap-1",
        className
      )}
      role="radiogroup"
      aria-label="Color theme"
    >
      <button
        type="button"
        role="radio"
        aria-checked={current === "dark"}
        onClick={() => setTheme("dark")}
        className={cn(
          "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
          current === "dark"
            ? "bg-card text-foreground shadow-xs border border-border/80"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        <Moon className="w-3.5 h-3.5 text-primary" />
        <span>Dark</span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={current === "light"}
        onClick={() => setTheme("light")}
        className={cn(
          "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
          current === "light"
            ? "bg-card text-foreground shadow-xs border border-border/80"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        <Sun className="w-3.5 h-3.5 text-amber-500" />
        <span>Light</span>
      </button>
    </div>
  );
}
