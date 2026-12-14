import Image from "next/image";
import { cn } from "@/lib/utils";
import logoFullLight from "@/public/brand/healer-logo-light.png";
import logoFullDark from "@/public/brand/healer-logo-dark.png";
import logoIconLight from "@/public/brand/healer-icon-light.png";
import logoIconDark from "@/public/brand/healer-icon-dark.png";

export interface HealerLogoProps {
  /** Render the full icon + wordmark lockup or the compact emblem only. */
  variant?: "full" | "icon";
  /** Preset heights tuned for headers, sidebars, and auth cards. */
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  priority?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<HealerLogoProps["size"]>, string> = {
  xs: "h-6",
  sm: "h-[26px]",
  md: "h-8 sm:h-9",
  lg: "h-9 sm:h-10",
};

/**
 * Theme-aware Healer brand logo.
 * Renders both light and dark assets via Tailwind `dark:` visibility classes
 * to prevent SSR hydration mismatch and layout shift on theme toggles.
 */
export function HealerLogo({
  variant = "full",
  size = "md",
  className,
  priority = true,
}: HealerLogoProps) {
  const lightSrc = variant === "icon" ? logoIconLight : logoFullLight;
  const darkSrc = variant === "icon" ? logoIconDark : logoFullDark;

  return (
    <span
      className={cn(
        "relative inline-flex items-center shrink-0 select-none",
        SIZE_CLASSES[size],
        className
      )}
    >
      <Image
        src={lightSrc}
        alt="Healer"
        priority={priority}
        className="h-full w-auto object-contain dark:hidden"
      />
      <Image
        src={darkSrc}
        alt="Healer"
        priority={priority}
        className="hidden h-full w-auto object-contain dark:block"
      />
    </span>
  );
}
