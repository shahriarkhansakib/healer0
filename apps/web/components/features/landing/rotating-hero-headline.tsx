"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const DEFAULT_WORDS = ["Peace", "Clarity", "Support", "Healing", "Connection"] as const;
const DEFAULT_INTERVAL_MS = 2500;

export interface RotatingHeroHeadlineProps {
  prefix?: string;
  words?: readonly string[];
  intervalMs?: number;
  align?: "left" | "center";
  className?: string;
}

/**
 * Leaf client component for the landing hero rotating headline.
 * Keeps client-side animation and interval state isolated while reserving
 * the widest word's box to guarantee zero layout shift.
 */
export function RotatingHeroHeadline({
  prefix = "Find your path to",
  words = DEFAULT_WORDS,
  intervalMs = DEFAULT_INTERVAL_MS,
  align = "center",
  className,
}: RotatingHeroHeadlineProps) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (words.length <= 1) return;

    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % words.length);
    }, intervalMs);

    return () => clearInterval(interval);
  }, [words.length, intervalMs]);

  const activeWord = words[index % words.length] ?? "";
  const widestWord = words.reduce(
    (longest, current) => (current.length > longest.length ? current : longest),
    ""
  );

  const isLeft = align === "left";

  return (
    <h1
      className={cn(
        "text-3xl sm:text-5xl md:text-7xl font-bold tracking-tighter text-foreground leading-[1.15] flex flex-col",
        isLeft ? "items-start text-left" : "items-center text-center",
        className
      )}
    >
      <span>{prefix}</span>
      <span
        className={cn(
          "relative flex w-full text-primary",
          isLeft ? "justify-start" : "justify-center"
        )}
      >
        {/* Invisible longest-word spacer prevents vertical/horizontal layout shift */}
        <span className="invisible select-none" aria-hidden="true">
          {widestWord}
        </span>
        <motion.span
          key={index}
          initial={{ opacity: 0, y: 20, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -20, filter: "blur(8px)" }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className={cn("absolute inset-x-0", isLeft ? "text-left" : "text-center")}
        >
          {activeWord}
        </motion.span>
      </span>
    </h1>
  );
}
