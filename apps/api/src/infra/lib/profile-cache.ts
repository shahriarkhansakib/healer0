import {
  db,
  patientProfiles,
  doctorProfiles,
  researcherProfiles,
  eq,
} from '@healer/db';
import { redis } from './redis';

export interface CachedUserProfiles {
  isPatient: boolean;
  isDoctor: boolean;
  isResearcher: boolean;
  doctorVerificationStatus: string | null;
}

const PROFILE_CACHE_TTL_SECONDS = 300;

function profileCacheKey(userId: string): string {
  return `user:profiles:${userId}`;
}

export async function getCachedUserProfiles(userId: string): Promise<CachedUserProfiles> {
  const key = profileCacheKey(userId);

  try {
    const cached = await redis.get(key);
    if (cached) {
      const parsed = JSON.parse(cached) as Partial<CachedUserProfiles>;
      if (
        typeof parsed.isPatient === 'boolean' &&
        typeof parsed.isDoctor === 'boolean' &&
        typeof parsed.isResearcher === 'boolean'
      ) {
        return {
          isPatient: parsed.isPatient,
          isDoctor: parsed.isDoctor,
          isResearcher: parsed.isResearcher,
          doctorVerificationStatus:
            typeof parsed.doctorVerificationStatus === 'string'
              ? parsed.doctorVerificationStatus
              : null,
        };
      }
    }
  } catch {
    // Fall through to DB lookup if cache read or parse fails.
  }

  let isPatient = false;
  let isDoctor = false;
  let isResearcher = false;
  let doctorVerificationStatus: string | null = null;

  const results = await Promise.allSettled([
    db.query.patientProfiles.findFirst({
      where: eq(patientProfiles.userId, userId),
      columns: { id: true },
    }),
    db.query.doctorProfiles.findFirst({
      where: eq(doctorProfiles.userId, userId),
      columns: { id: true, verificationStatus: true },
    }),
    db.query.researcherProfiles.findFirst({
      where: eq(researcherProfiles.userId, userId),
      columns: { id: true, isActive: true },
    }),
  ]);

  if (results[0].status === 'fulfilled' && results[0].value) {
    isPatient = true;
  }
  if (results[1].status === 'fulfilled' && results[1].value) {
    isDoctor = true;
    doctorVerificationStatus = results[1].value.verificationStatus ?? null;
  }
  if (
    results[2].status === 'fulfilled' &&
    results[2].value &&
    results[2].value.isActive !== false
  ) {
    isResearcher = true;
  }

  const profileFlags: CachedUserProfiles = {
    isPatient,
    isDoctor,
    isResearcher,
    doctorVerificationStatus,
  };

  try {
    await redis.set(key, JSON.stringify(profileFlags), PROFILE_CACHE_TTL_SECONDS);
  } catch {
    // Cache write failure should not block authentication.
  }

  return profileFlags;
}

export async function invalidateUserProfilesCache(userId: string): Promise<void> {
  try {
    await redis.del(profileCacheKey(userId));
  } catch {
    // Best-effort invalidation.
  }
}
