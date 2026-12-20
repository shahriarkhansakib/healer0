import type { ConsultationModesConfig, PersonalOffDate } from '@healer/db';

export const ALL_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export type WeekdayName = (typeof ALL_WEEKDAYS)[number];
export type ConsultationModeKey = 'Video' | 'Chat' | 'Physical';

/**
 * Resolves the doctor's weekly working days.
 * Prefers explicit `availableDays`; falls back to excluding `offDay` for legacy rows.
 */
export function resolveAvailableDays(
  availableDays?: string[] | null,
  offDay?: string | null
): string[] {
  if (Array.isArray(availableDays) && availableDays.length > 0) {
    const valid = availableDays.filter((day) =>
      ALL_WEEKDAYS.some((w) => w.toLowerCase() === day.toLowerCase())
    );
    if (valid.length > 0) {
      return ALL_WEEKDAYS.filter((w) =>
        valid.some((d) => d.toLowerCase() === w.toLowerCase())
      );
    }
  }

  const normalizedOff = (offDay || 'Sunday').toLowerCase();
  if (normalizedOff === 'none' || normalizedOff.trim() === '') {
    return [...ALL_WEEKDAYS];
  }

  return ALL_WEEKDAYS.filter((w) => !normalizedOff.includes(w.toLowerCase()));
}

/**
 * Derives a compact human-readable off-day string from weekly available days.
 */
export function deriveOffDayLabel(availableDays: string[]): string {
  const offDays = ALL_WEEKDAYS.filter(
    (w) => !availableDays.some((d) => d.toLowerCase() === w.toLowerCase())
  );
  if (offDays.length === 0) return 'None';
  return offDays.join(', ');
}

/**
 * Normalizes per-mode consultation config and fees.
 * Falls back to enabling all three modes at `baseFee` for legacy rows.
 */
export function resolveConsultationModes(
  modes?: Partial<ConsultationModesConfig> | null,
  baseFee = 1500
): ConsultationModesConfig {
  const safeBase = Number.isFinite(baseFee) && baseFee >= 0 ? Math.round(baseFee) : 1500;
  return {
    Video: {
      enabled: modes?.Video?.enabled ?? true,
      fee:
        typeof modes?.Video?.fee === 'number' && modes.Video.fee >= 0
          ? Math.round(modes.Video.fee)
          : safeBase,
    },
    Chat: {
      enabled: modes?.Chat?.enabled ?? true,
      fee:
        typeof modes?.Chat?.fee === 'number' && modes.Chat.fee >= 0
          ? Math.round(modes.Chat.fee)
          : safeBase,
    },
    Physical: {
      enabled: modes?.Physical?.enabled ?? true,
      fee:
        typeof modes?.Physical?.fee === 'number' && modes.Physical.fee >= 0
          ? Math.round(modes.Physical.fee)
          : safeBase,
    },
  };
}

/**
 * Computes the lowest visit fee among enabled consultation modes so directory
 * cards and fee sorting always reflect the doctor's real starting price.
 */
export function deriveBaseVisitFee(
  modes: ConsultationModesConfig,
  fallbackFee = 1500
): number {
  const enabledFees = (['Video', 'Chat', 'Physical'] as ConsultationModeKey[])
    .filter((key) => modes[key].enabled)
    .map((key) => modes[key].fee);

  if (enabledFees.length === 0) return fallbackFee;
  return Math.min(...enabledFees);
}

/**
 * Normalizes and deduplicates personal off dates (sorted chronologically).
 */
export function normalizePersonalOffDates(
  dates?: PersonalOffDate[] | null
): PersonalOffDate[] {
  if (!Array.isArray(dates)) return [];
  const byDate = new Map<string, PersonalOffDate>();

  for (const entry of dates) {
    if (!entry || typeof entry.date !== 'string') continue;
    const trimmed = entry.date.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) continue;
    byDate.set(trimmed, {
      date: trimmed,
      reason: entry.reason?.trim() || 'Personal day off',
    });
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function findPersonalOffDate(
  dates: PersonalOffDate[] | null | undefined,
  dateStr: string
): PersonalOffDate | null {
  if (!Array.isArray(dates)) return null;
  return dates.find((entry) => entry.date === dateStr) ?? null;
}

export function formatLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
