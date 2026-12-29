import crypto from 'node:crypto';
import { Context, Next } from 'hono';
import { auth } from '../lib/auth';
import { redis } from '../lib/redis';
import type { Session, User } from '@healer/db';

const SESSION_CACHE_TTL_SECONDS = 30;

function extractSessionToken(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith('__Secure-better-auth.session_token=')) {
      return trimmed.slice('__Secure-better-auth.session_token='.length) || null;
    }
    if (trimmed.startsWith('better-auth.session_token=')) {
      return trimmed.slice('better-auth.session_token='.length) || null;
    }
  }
  return null;
}

/**
 * The canonical Hono context variable shape injected by requireAuth.
 * Every downstream middleware and controller reads from these keys.
 */
export type AuthVariables = {
  user: User;
  session: Session;
};

/**
 * requireAuth — validates the Better Auth session from the incoming request headers
 * and injects `user` and `session` into the Hono context for downstream handlers.
 *
 * Uses a short-lived Redis read-through cache keyed by a SHA-256 hash of the session
 * cookie token so rapid polling (e.g. stranger chat) avoids hitting Postgres on every request.
 *
 * Must be the first auth-related middleware on any protected route.
 */
export async function requireAuth(
  c: Context<{ Variables: AuthVariables }>,
  next: Next,
) {
  const token = extractSessionToken(c.req.header('cookie') ?? null);
  const cacheKey = token
    ? `auth:sess:${crypto.createHash('sha256').update(token).digest('hex')}`
    : null;

  if (cacheKey) {
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as { user?: User; session?: Session };
        const expiresAt = parsed?.session?.expiresAt;
        if (
          parsed?.user &&
          parsed?.session &&
          expiresAt &&
          new Date(expiresAt).getTime() > Date.now()
        ) {
          c.set('user', parsed.user);
          c.set('session', parsed.session);
          await next();
          return;
        }
      }
    } catch {
      // Fall through to Better Auth verification if cache read fails.
    }
  }

  const sessionData = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (!sessionData?.user || !sessionData?.session) {
    return c.json({ error: 'Unauthorized', message: 'You must be logged in.' }, 401);
  }

  if (cacheKey) {
    try {
      await redis.set(
        cacheKey,
        JSON.stringify({ user: sessionData.user, session: sessionData.session }),
        SESSION_CACHE_TTL_SECONDS,
      );
    } catch {
      // Cache write failure should not block the request.
    }
  }

  // Cast is safe: Better Auth returns a full user record matching our Drizzle schema.
  c.set('user', sessionData.user as User);
  c.set('session', sessionData.session as Session);

  await next();
}

/**
 * requireActiveAccount — must run after requireAuth.
 * Rejects requests from suspended or banned accounts before they reach business logic.
 */
export async function requireActiveAccount(
  c: Context<{ Variables: AuthVariables }>,
  next: Next,
) {
  const user = c.get('user');

  if (user.status !== 'active') {
    return c.json(
      { error: 'Forbidden', message: 'Your account has been suspended or banned.' },
      403,
    );
  }

  await next();
}
