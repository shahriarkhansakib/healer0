import { Hono } from 'hono';
import { auth } from '../../infra/lib/auth';
import { withFullCsrfToken } from '../../infra/lib/csrf-token';
import {
  db,
  users,
  patientProfiles,
  doctorProfiles,
  researcherProfiles,
  userProfiles,
  userPreferences,
  privacyConsents,
  eq,
} from '@healer/db';
import { logger } from '../../infra/lib/logger';
import {
  getCachedUserProfiles,
  invalidateUserProfilesCache,
} from '../../infra/lib/profile-cache';

const authRouter = new Hono();

/**
 * GET /api/auth/me
 * Returns the current session's user object together with profile flags
 * so the Next.js middleware can gate routes without additional DB calls.
 */
authRouter.get('/me', async (c) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json(null, 401);

  const { user } = session;

  // Fast path: serve profile flags from Redis cache when the user already has
  // all expected profiles provisioned for their role.
  const cached = await getCachedUserProfiles(user.id);
  const needsDoctorProvision =
    !cached.isDoctor && (user.role === 'doctor' || user.role === 'super_admin');
  const needsPatientProvision =
    !cached.isPatient &&
    (user.role === 'user' ||
      user.role === 'patient' ||
      user.role === 'doctor' ||
      user.role === 'super_admin');
  const needsResearcherProvision =
    !cached.isResearcher &&
    (user.role === 'researcher' || user.role === 'super_admin');
  const needsRoleSync =
    cached.isDoctor &&
    user.role !== 'doctor' &&
    user.role !== 'admin' &&
    user.role !== 'super_admin';

  if (
    !needsDoctorProvision &&
    !needsPatientProvision &&
    !needsResearcherProvision &&
    !needsRoleSync
  ) {
    return c.json({
      ...session,
      profiles: {
        isPatient:
          cached.isPatient ||
          user.role === 'user' ||
          user.role === 'patient' ||
          user.role === 'super_admin',
        isDoctor:
          cached.isDoctor ||
          user.role === 'doctor' ||
          user.role === 'super_admin',
        isResearcher:
          cached.isResearcher ||
          user.role === 'researcher' ||
          user.role === 'super_admin',
        doctorVerificationStatus:
          user.role === 'super_admin'
            ? 'verified'
            : cached.doctorVerificationStatus,
      },
    });
  }

  let didMutateProfiles = false;
  let patientProfile: { id: string } | null = null;
  let doctorProfile: { id: string; verificationStatus: string } | null = null;
  let researcherProfile: { id: string; isActive?: boolean } | null = null;

  try {
    const results = await Promise.allSettled([
      db.query.patientProfiles.findFirst({
        where: eq(patientProfiles.userId, user.id),
        columns: { id: true },
      }),
      db.query.doctorProfiles.findFirst({
        where: eq(doctorProfiles.userId, user.id),
        columns: { id: true, verificationStatus: true },
      }),
      db.query.researcherProfiles.findFirst({
        where: eq(researcherProfiles.userId, user.id),
        columns: { id: true, isActive: true },
      }),
    ]);
    if (results[0].status === 'fulfilled') patientProfile = results[0].value || null;
    if (results[1].status === 'fulfilled') doctorProfile = results[1].value || null;
    if (results[2].status === 'fulfilled') researcherProfile = results[2].value || null;
  } catch (err) {
    logger.error({ err }, 'Error querying profiles in /api/auth/me');
  }

  if (!doctorProfile && (user.role === 'doctor' || user.role === 'super_admin')) {
    const [created] = await db
      .insert(doctorProfiles)
      .values({
        userId: user.id,
        specialization: user.role === 'super_admin' ? 'General Medicine' : 'Pending Verification',
        licenseNumber: user.role === 'super_admin' ? 'MD-ACTIVE' : 'PENDING',
        verificationStatus: user.role === 'super_admin' ? 'verified' : 'unverified',
        isDemo: user.role === 'super_admin',
      })
      .onConflictDoNothing()
      .returning({ id: doctorProfiles.id, verificationStatus: doctorProfiles.verificationStatus });
    if (created) {
      doctorProfile = created;
      didMutateProfiles = true;
    }
  }

  if (doctorProfile && user.role !== 'doctor' && user.role !== 'admin' && user.role !== 'super_admin') {
    await db
      .update(users)
      .set({ role: 'doctor' })
      .where(eq(users.id, user.id));
    user.role = 'doctor';
    didMutateProfiles = true;
  }

  if (!patientProfile && (user.role === 'user' || user.role === 'patient' || user.role === 'doctor' || user.role === 'super_admin')) {
    const [created] = await db
      .insert(patientProfiles)
      .values({
        userId: user.id,
      })
      .onConflictDoNothing()
      .returning({ id: patientProfiles.id });
    if (created) {
      patientProfile = created;
      didMutateProfiles = true;
    }
  }

  if (!researcherProfile && (user.role === 'user' || user.role === 'patient' || user.role === 'researcher' || user.role === 'super_admin')) {
    const isActuallyResearcher = user.role === 'researcher' || user.role === 'super_admin';
    const [createdRes] = await db
      .insert(researcherProfiles)
      .values({
        userId: user.id,
        institution: 'Independent Research',
        researchField: 'Mental Health & Clinical Studies',
        isActive: isActuallyResearcher,
      })
      .onConflictDoNothing()
      .returning({ id: researcherProfiles.id });
    if (createdRes) {
      researcherProfile = { id: createdRes.id, isActive: isActuallyResearcher };
      didMutateProfiles = true;
    }
  }

  if (didMutateProfiles) {
    await invalidateUserProfilesCache(user.id);
  }

  const isDoc = !!doctorProfile || user.role === 'doctor' || user.role === 'super_admin';
  const isPat = !!patientProfile || user.role === 'user' || user.role === 'patient' || user.role === 'super_admin';
  const isRes = (!!researcherProfile && researcherProfile.isActive !== false) || user.role === 'researcher' || user.role === 'super_admin';

  return c.json({
    ...session,
    profiles: {
      isPatient: isPat,
      isDoctor: isDoc,
      isResearcher: isRes,
      doctorVerificationStatus:
        user.role === 'super_admin'
          ? 'verified'
          : doctorProfile?.verificationStatus ?? null,
    },
  });
});

/**
 * POST /api/auth/setup-profiles
 * Called once after sign-up to provision the user's domain profile records.
 * Every user gets a patient profile by default. Doctor profile is optional.
 */
authRouter.post('/setup-profiles', async (c) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  const body = await c.req.json().catch(() => ({}) as Record<string, unknown>);

  let userId = session?.user?.id;
  let userName = session?.user?.name;

  // Fallback: If session cookie was still in flight immediately after sign-up, resolve user by body.userId
  if (!userId && typeof body.userId === 'string') {
    const user = await db.query.users.findFirst({
      where: eq(users.id, body.userId),
      columns: { id: true, name: true },
    });
    if (user) {
      userId = user.id;
      userName = user.name;
    }
  }

  if (!userId) {
    return c.json({ error: 'Unauthorized', message: 'User session not found.' }, 401);
  }

  try {
    // Every registered user receives a patient profile — it is the universal baseline.
    await db
      .insert(patientProfiles)
      .values({
        userId,
        bloodType: typeof body.bloodType === 'string' ? body.bloodType : null,
        dateOfBirth:
          typeof body.dateOfBirth === 'string' ? new Date(body.dateOfBirth) : null,
      })
      .onConflictDoNothing();

    // Researcher profile is provisioned with default disabled status
    await db
      .insert(researcherProfiles)
      .values({
        userId,
        institution:
          typeof body.institution === 'string'
            ? body.institution
            : 'Independent Research',
        researchField:
          typeof body.researchField === 'string'
            ? body.researchField
            : 'Mental Health & Clinical Studies',
        isActive: false,
      })
      .onConflictDoNothing();

    // Doctor profile is only created when the user explicitly registers as a clinician.
    // Verification credentials are collected separately in the dashboard before unlocking clinical features.
    if (body.isDoctor === true) {
      await db
        .insert(doctorProfiles)
        .values({
          userId,
          specialization: 'Pending Verification',
          licenseNumber: 'PENDING',
          hospitalAffiliation: null,
          verificationStatus: 'unverified',
        })
        .onConflictDoNothing();

      await db
        .update(users)
        .set({ role: 'doctor' })
        .where(eq(users.id, userId));
    }

    // Provision demographic profile record (Table 2)
    await db
      .insert(userProfiles)
      .values({
        userId,
        fullName: userName || null,
        language: 'en',
      })
      .onConflictDoNothing();

    // Provision default user preferences (Table 3)
    await db
      .insert(userPreferences)
      .values({
        userId,
        aiMemoryEnabled: true,
        moodTrackingEnabled: true,
        anonymousMode: false,
        notificationEnabled: true,
        researcherModeEnabled: false,
      })
      .onConflictDoNothing();

    // Provision default privacy consents (Table 20)
    const existingConsents = await db.query.privacyConsents.findMany({
      where: eq(privacyConsents.userId, userId),
    });
    if (existingConsents.length === 0) {
      await db.insert(privacyConsents).values([
        { userId, consentType: 'AI Memory', accepted: true, acceptedDate: new Date() },
        { userId, consentType: 'Research Participation', accepted: false },
        { userId, consentType: 'Data Sharing', accepted: false },
      ]);
    }

    await invalidateUserProfilesCache(userId);
    return c.json({ success: true });
  } catch (err: unknown) {
    logger.error({ err }, 'setup-profiles failed');
    const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
    return c.json({ error: 'Internal Server Error', message }, 500);
  }
});

/**
 * POST /api/auth/profiles/:role
 * Idempotent endpoint to attach a single domain profile to the calling user.
 * Safe to call multiple times — uses onConflictDoNothing.
 */
authRouter.post('/profiles/:role', async (c) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: 'Unauthorized' }, 401);

  const role = c.req.param('role');
  const userId = session.user.id;

  try {
    if (role === 'patient') {
      await db.insert(patientProfiles).values({ userId }).onConflictDoNothing();
    } else if (role === 'doctor') {
      await db
        .insert(doctorProfiles)
        .values({ userId, specialization: 'General', licenseNumber: 'PENDING' })
        .onConflictDoNothing();
    } else if (role === 'researcher') {
      await db
        .insert(researcherProfiles)
        .values({ userId, institution: 'Independent', researchField: 'General' })
        .onConflictDoNothing();
    } else {
      return c.json({ error: 'Bad Request', message: `Unknown profile type: ${role}` }, 400);
    }

    await invalidateUserProfilesCache(userId);
    return c.json({ success: true });
  } catch (err: unknown) {
    logger.error({ err }, `profiles/${role} failed`);
    const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
    return c.json({ error: 'Internal Server Error', message }, 500);
  }
});

/**
 * GET /api/auth/csrf — Better Auth's own endpoint, with its first response corrected.
 * See withFullCsrfToken for why.
 */
authRouter.get('/csrf', async (c) => {
  try {
    return await withFullCsrfToken(await auth.handler(c.req.raw));
  } catch (err: unknown) {
    logger.error({ err }, 'CSRF token request failed');
    return c.json(
      { error: 'Internal Server Error', message: 'Could not start a secure session. Please try again.' },
      500,
    );
  }
});

/**
 * ALL /api/auth/* — Better Auth handler for sign-in, sign-up, sessions, etc.
 * Must be last so the explicit routes above take precedence.
 */
authRouter.on(['POST', 'GET'], '/*', async (c) => {
  try {
    const res = await auth.handler(c.req.raw);
    if (res.status >= 400) {
      const body = await res.clone().text().catch(() => 'no body');
      logger.error(
        { status: res.status, method: c.req.method, url: c.req.url, body },
        'BetterAuth error',
      );
    }
    return res;
  } catch (err: unknown) {
    logger.error({ err, method: c.req.method, url: c.req.url }, 'BetterAuth exception');
    const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
    return c.json({ error: 'Internal Server Error', message }, 500);
  }
});

export { authRouter };
