import { createMiddleware } from 'hono/factory';
import { getCachedUserProfiles } from '../lib/profile-cache';
import type { AuthVariables } from './auth';

type ProfileType = 'patient' | 'doctor' | 'researcher';

/**
 * requireProfile — must run after requireAuth + requireActiveAccount.
 *
 * Reads `user` from the Hono context (set by requireAuth) and checks
 * that the corresponding domain profile record exists in the database.
 *
 * Super admins bypass profile checks entirely — they have unrestricted
 * read access across all domain namespaces for auditing purposes.
 */
export const requireProfile = (profileType: ProfileType) => {
  return createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
    /* Support both context shapes:
       - requireAuth sets c.set('user', ...) and c.set('session', ...)
       - some legacy paths set c.set('sessionData', { user, session }) */
    const user = c.get('user') ?? (c.get('sessionData' as any) as any)?.user;

    if (!user) {
      return c.json({ error: 'Unauthorized', message: 'No active session.' }, 401);
    }

    // Super admins have full cross-domain access for oversight and auditing.
    if (user.role === 'super_admin') {
      await next();
      return;
    }

    const profiles = await getCachedUserProfiles(user.id);
    const hasProfile =
      profileType === 'patient'
        ? profiles.isPatient
        : profileType === 'doctor'
          ? profiles.isDoctor
          : profiles.isResearcher;

    if (!hasProfile) {
      return c.json(
        {
          error: 'Forbidden',
          message: `A valid ${profileType} profile is required to access this resource.`,
        },
        403,
      );
    }

    await next();
  });
};

/**
 * requireVerifiedDoctor — must run after requireAuth + requireProfile('doctor').
 *
 * Ensures that a psychologist/doctor has been verified by a Super Admin
 * before accessing any clinical dashboard endpoints.
 * Super admins bypass this check.
 */
export const requireVerifiedDoctor = () => {
  return createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
    const user = c.get('user') ?? (c.get('sessionData' as any) as any)?.user;

    if (!user) {
      return c.json({ error: 'Unauthorized', message: 'No active session.' }, 401);
    }

    if (user.role === 'super_admin') {
      await next();
      return;
    }

    const profiles = await getCachedUserProfiles(user.id);

    if (!profiles.isDoctor || profiles.doctorVerificationStatus !== 'verified') {
      return c.json(
        {
          error: 'VerificationRequired',
          message: 'Your psychologist account must be verified by a Super Admin before accessing this resource.',
        },
        403,
      );
    }

    await next();
  });
};
