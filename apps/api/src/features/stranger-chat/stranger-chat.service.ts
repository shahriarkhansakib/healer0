import {
  db,
  strangerChatQueue,
  strangerChatSessions,
  strangerChatMessages,
  strangerChatBlocks,
  strangerChatReports,
  eq,
  and,
  or,
  ne,
  lt,
  gte,
  isNull,
  asc,
  desc,
  notInArray,
  sql,
  type StrangerChatSession,
  type StrangerTranscriptEntry,
} from '@healer/db';
import { redis } from '../../infra/lib/redis';
import {
  HEARTBEAT_STALE_MS,
  TYPING_ACTIVE_MS,
  createStrangerAudioToken,
  deleteLiveKitRoom,
  detectPii,
  generateDistinctPseudonyms,
  isLiveKitConfigured,
  moderateStrangerMessage,
} from './stranger-chat.utils';

export type StrangerSlot = 'A' | 'B';

export type SanitizedStrangerMessage = {
  id: string;
  sender: 'me' | 'stranger' | 'system';
  messageText: string;
  aiModerationStatus: string;
  createdAt: string;
};

export type StrangerAudioCallDto = {
  status: 'idle' | 'requested' | 'active';
  requestedByMe: boolean;
  requestedByPartner: boolean;
  startedAt: string | null;
};

export type StrangerCredentialShareDto = {
  unlocked: boolean;
  requestedByMe: boolean;
  requestedByPartner: boolean;
};

export type StrangerSessionDto = {
  id: string;
  mySlot: StrangerSlot;
  myAlias: string;
  myAvatarColor: string;
  partnerAlias: string;
  partnerAvatarColor: string;
  topic: string | null;
  piiUnlocked: boolean;
  credentialShare: StrangerCredentialShareDto;
  partnerTyping: boolean;
  totalMessages: number;
  canRequestAudio: boolean;
  audioCall: StrangerAudioCallDto;
  createdAt: string;
};

export type StrangerStateResponse = {
  state: 'idle' | 'waiting' | 'active' | 'ended';
  livekitConfigured: boolean;
  waiting?: {
    topic: string | null;
    queuedAt: string;
  };
  session?: StrangerSessionDto;
  messages?: SanitizedStrangerMessage[];
  messagesDelta?: boolean;
  endedReason?: 'partner_left' | 'timeout' | 'self_ended';
};

const typingKey = (sessionId: string, slot: StrangerSlot) =>
  `stranger:typing:${sessionId}:${slot}`;
const activeSlotKey = (userId: string) => `stranger:active:${userId}`;
const sessionHbKey = (sessionId: string, slot: StrangerSlot) =>
  `stranger:hb:${sessionId}:${slot}`;
const queueHbKey = (queueId: string) => `stranger:qhb:${queueId}`;

function getMySlot(session: StrangerChatSession, userId: string): StrangerSlot | null {
  if (session.userAId === userId) return 'A';
  if (session.userBId === userId) return 'B';
  return null;
}

function buildSessionDto(
  session: StrangerChatSession,
  mySlot: StrangerSlot,
  now: Date,
  redisPartnerTyping = false,
): StrangerSessionDto {
  const isA = mySlot === 'A';
  const partnerTypingAt = isA ? session.userBTypingAt : session.userATypingAt;
  const partnerTyping =
    redisPartnerTyping ||
    (Boolean(partnerTypingAt) && now.getTime() - (partnerTypingAt?.getTime() ?? 0) <= TYPING_ACTIVE_MS);

  const totalMessages = session.messageCountA + session.messageCountB;
  const audioStatus = (session.audioCallStatus as 'idle' | 'requested' | 'active') || 'idle';

  const myConsent = isA ? session.userACredentialConsent : session.userBCredentialConsent;
  const partnerConsent = isA ? session.userBCredentialConsent : session.userACredentialConsent;
  const isPendingCredentialRequest =
    !session.piiUnlocked && Boolean(session.credentialPromptTriggeredAt);

  return {
    id: session.id,
    mySlot,
    myAlias: isA ? session.aliasA : session.aliasB,
    myAvatarColor: isA ? session.avatarColorA : session.avatarColorB,
    partnerAlias: isA ? session.aliasB : session.aliasA,
    partnerAvatarColor: isA ? session.avatarColorB : session.avatarColorA,
    topic: session.topic,
    piiUnlocked: session.piiUnlocked,
    credentialShare: {
      unlocked: session.piiUnlocked,
      requestedByMe:
        isPendingCredentialRequest && myConsent === 'accepted' && partnerConsent === 'pending',
      requestedByPartner:
        isPendingCredentialRequest && partnerConsent === 'accepted' && myConsent === 'pending',
    },
    partnerTyping,
    totalMessages,
    canRequestAudio: audioStatus === 'idle',
    audioCall: {
      status: audioStatus,
      requestedByMe: audioStatus === 'requested' && session.audioCallRequestedBy === mySlot,
      requestedByPartner:
        audioStatus === 'requested' &&
        Boolean(session.audioCallRequestedBy) &&
        session.audioCallRequestedBy !== mySlot,
      startedAt: session.audioCallStartedAt ? session.audioCallStartedAt.toISOString() : null,
    },
    createdAt: session.createdAt.toISOString(),
  };
}

async function wipeSessionMessagesAndRoom(session: StrangerChatSession): Promise<void> {
  await db.delete(strangerChatMessages).where(eq(strangerChatMessages.sessionId, session.id));
  if (session.audioRoomName) {
    await deleteLiveKitRoom(session.audioRoomName);
  }
}

let ensureTablesPromise: Promise<void> | null = null;

/**
 * Ensures the 5 stranger_chat_* tables exist in environments where
 * drizzle-kit push has not been run manually (e.g. Vercel + Neon cold start).
 * Cached in-memory so it runs at most once per serverless instance.
 */
async function ensureStrangerChatTables(): Promise<void> {
  if (!ensureTablesPromise) {
    ensureTablesPromise = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "stranger_chat_queue" (
          "id" text PRIMARY KEY NOT NULL,
          "user_id" text NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
          "topic" text,
          "status" text DEFAULT 'waiting' NOT NULL,
          "last_heartbeat_at" timestamp DEFAULT now() NOT NULL,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        )
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "stranger_chat_sessions" (
          "id" text PRIMARY KEY NOT NULL,
          "user_a_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "user_b_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "alias_a" text NOT NULL,
          "alias_b" text NOT NULL,
          "avatar_color_a" text DEFAULT 'sky' NOT NULL,
          "avatar_color_b" text DEFAULT 'emerald' NOT NULL,
          "topic" text,
          "status" text DEFAULT 'active' NOT NULL,
          "ended_by" text,
          "ended_at" timestamp,
          "user_a_last_seen_at" timestamp DEFAULT now() NOT NULL,
          "user_b_last_seen_at" timestamp DEFAULT now() NOT NULL,
          "user_a_typing_at" timestamp,
          "user_b_typing_at" timestamp,
          "message_count_a" integer DEFAULT 0 NOT NULL,
          "message_count_b" integer DEFAULT 0 NOT NULL,
          "credential_prompt_triggered_at" timestamp,
          "user_a_credential_consent" text DEFAULT 'pending' NOT NULL,
          "user_b_credential_consent" text DEFAULT 'pending' NOT NULL,
          "pii_unlocked" boolean DEFAULT false NOT NULL,
          "audio_call_status" text DEFAULT 'idle' NOT NULL,
          "audio_call_requested_by" text,
          "audio_room_name" text,
          "audio_call_started_at" timestamp,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        )
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "stranger_chat_messages" (
          "id" text PRIMARY KEY NOT NULL,
          "session_id" text NOT NULL REFERENCES "stranger_chat_sessions"("id") ON DELETE CASCADE,
          "sender_slot" text NOT NULL,
          "message_text" text NOT NULL,
          "ai_moderation_status" text DEFAULT 'Approved' NOT NULL,
          "created_at" timestamp DEFAULT now() NOT NULL
        )
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "stranger_chat_blocks" (
          "id" text PRIMARY KEY NOT NULL,
          "blocker_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "blocked_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "created_at" timestamp DEFAULT now() NOT NULL
        )
      `);

      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "stranger_chat_blocks_pair_idx"
        ON "stranger_chat_blocks" ("blocker_user_id", "blocked_user_id")
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "stranger_chat_reports" (
          "id" text PRIMARY KEY NOT NULL,
          "session_id" text,
          "reporter_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "reported_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "reason" text NOT NULL,
          "details" text,
          "transcript_snapshot" jsonb NOT NULL,
          "status" text DEFAULT 'open' NOT NULL,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        )
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS "stranger_chat_queue_match_idx"
        ON "stranger_chat_queue" ("status", "topic", "created_at")
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS "stranger_chat_queue_heartbeat_idx"
        ON "stranger_chat_queue" ("last_heartbeat_at")
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS "stranger_chat_sessions_user_a_idx"
        ON "stranger_chat_sessions" ("status", "user_a_id")
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS "stranger_chat_sessions_user_b_idx"
        ON "stranger_chat_sessions" ("status", "user_b_id")
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS "stranger_chat_messages_session_created_idx"
        ON "stranger_chat_messages" ("session_id", "created_at")
      `);
    })().catch((err) => {
      ensureTablesPromise = null;
      throw err;
    });
  }

  await ensureTablesPromise;
}

const CLEANUP_INTERVAL_MS = 15_000;
const CLEANUP_LOCK_KEY = 'stranger:cleanup:lock';
let lastCleanupCheckAt = 0;

export const StrangerChatService = {
  /**
   * Removes stale queue waiters and closes abandoned active sessions
   * whose participants stopped polling past HEARTBEAT_STALE_MS.
   * Throttled in-process and via Redis lock so polling does not hammer Postgres.
   */
  async cleanupStaleState(force = false): Promise<void> {
    await ensureStrangerChatTables();

    if (!force) {
      const nowMs = Date.now();
      if (nowMs - lastCleanupCheckAt < CLEANUP_INTERVAL_MS) {
        return;
      }
      lastCleanupCheckAt = nowMs;

      const acquired = await redis.setNx(CLEANUP_LOCK_KEY, '1', 15);
      if (!acquired) {
        return;
      }
    }

    const cutoff = new Date(Date.now() - HEARTBEAT_STALE_MS);

    await db.delete(strangerChatQueue).where(lt(strangerChatQueue.lastHeartbeatAt, cutoff));

    const staleSessions = await db.query.strangerChatSessions.findMany({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          lt(strangerChatSessions.userALastSeenAt, cutoff),
          lt(strangerChatSessions.userBLastSeenAt, cutoff),
        ),
      ),
    });

    for (const s of staleSessions) {
      await db
        .update(strangerChatSessions)
        .set({
          status: 'ended',
          endedBy: 'timeout',
          endedAt: new Date(),
          audioCallStatus: 'idle',
          audioCallRequestedBy: null,
          audioRoomName: null,
        })
        .where(and(eq(strangerChatSessions.id, s.id), eq(strangerChatSessions.status, 'active')));

      await wipeSessionMessagesAndRoom(s);
    }
  },

  /**
   * Attempts atomic FIFO pairing inside a transaction using FOR UPDATE SKIP LOCKED.
   * Pure random when topic is null; exact topic match when topic is provided.
   */
  async tryMatchUser(userId: string, topic: string | null): Promise<{ matched: boolean; sessionId?: string }> {
    const cutoff = new Date(Date.now() - HEARTBEAT_STALE_MS);

    const blocks = await db.query.strangerChatBlocks.findMany({
      where: or(
        eq(strangerChatBlocks.blockerUserId, userId),
        eq(strangerChatBlocks.blockedUserId, userId),
      ),
    });

    const excludedUserIds = new Set<string>([userId]);
    for (const b of blocks) {
      excludedUserIds.add(b.blockerUserId);
      excludedUserIds.add(b.blockedUserId);
    }

    const result = await db.transaction(async (tx) => {
      const topicCondition = topic
        ? eq(strangerChatQueue.topic, topic)
        : isNull(strangerChatQueue.topic);

      const candidates = await tx
        .select()
        .from(strangerChatQueue)
        .where(
          and(
            eq(strangerChatQueue.status, 'waiting'),
            gte(strangerChatQueue.lastHeartbeatAt, cutoff),
            topicCondition,
            notInArray(strangerChatQueue.userId, Array.from(excludedUserIds)),
          ),
        )
        .orderBy(asc(strangerChatQueue.createdAt))
        .limit(1)
        .for('update', { skipLocked: true });

      const partnerQueue = candidates[0];
      if (!partnerQueue) {
        return { matched: false as const };
      }

      // Ensure partner does not already have an active session
      const partnerActive = await tx.query.strangerChatSessions.findFirst({
        where: and(
          eq(strangerChatSessions.status, 'active'),
          or(
            eq(strangerChatSessions.userAId, partnerQueue.userId),
            eq(strangerChatSessions.userBId, partnerQueue.userId),
          ),
        ),
      });

      if (partnerActive) {
        await tx.delete(strangerChatQueue).where(eq(strangerChatQueue.id, partnerQueue.id));
        return { matched: false as const };
      }

      // Remove both users from queue
      await tx.delete(strangerChatQueue).where(
        or(
          eq(strangerChatQueue.userId, partnerQueue.userId),
          eq(strangerChatQueue.userId, userId),
        ),
      );

      const { aliasA, colorA, aliasB, colorB } = generateDistinctPseudonyms();
      const now = new Date();

      const [session] = await tx
        .insert(strangerChatSessions)
        .values({
          userAId: partnerQueue.userId,
          userBId: userId,
          aliasA,
          aliasB,
          avatarColorA: colorA,
          avatarColorB: colorB,
          topic: topic ?? null,
          status: 'active',
          userALastSeenAt: now,
          userBLastSeenAt: now,
        })
        .returning();

      const topicLabel = topic ? `Topic: ${topic}` : 'Pure Random Match';
      await tx.insert(strangerChatMessages).values({
        sessionId: session.id,
        senderSlot: 'system',
        messageText: `Connected (${topicLabel}). Phone numbers, emails, links, and social handles are blocked by default for your privacy.`,
        aiModerationStatus: 'Approved',
      });

      return { matched: true as const, sessionId: session.id };
    });

    return result;
  },

  async joinQueue(userId: string, rawTopic?: string | null): Promise<StrangerStateResponse> {
    await this.cleanupStaleState(true);

    const topic = rawTopic?.trim() ? rawTopic.trim() : null;

    // Close any lingering active session belonging to this user first
    await this.endSession(userId, 'self_ended');
    await db.delete(strangerChatQueue).where(eq(strangerChatQueue.userId, userId));

    const match = await this.tryMatchUser(userId, topic);
    if (match.matched) {
      return this.getState(userId);
    }

    await db
      .insert(strangerChatQueue)
      .values({
        userId,
        topic,
        status: 'waiting',
        lastHeartbeatAt: new Date(),
      })
      .onConflictDoUpdate({
        target: strangerChatQueue.userId,
        set: {
          topic,
          status: 'waiting',
          lastHeartbeatAt: new Date(),
        },
      });

    return this.getState(userId);
  },

  async leaveQueue(userId: string): Promise<void> {
    await ensureStrangerChatTables();
    await db.delete(strangerChatQueue).where(eq(strangerChatQueue.userId, userId));
  },

  async getState(
    userId: string,
    lastSessionId?: string,
    afterIso?: string,
    clientSessionId?: string,
  ): Promise<StrangerStateResponse> {
    await this.cleanupStaleState();

    const now = new Date();
    const livekitConfigured = isLiveKitConfigured();

    // 1. Check for active session
    const activeSession = await db.query.strangerChatSessions.findFirst({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
    });

    if (activeSession) {
      const mySlot = getMySlot(activeSession, userId);
      if (!mySlot) {
        return { state: 'idle', livekitConfigured };
      }

      const partnerSlot: StrangerSlot = mySlot === 'A' ? 'B' : 'A';

      // Cache active slot mapping for zero-DB setTyping calls, throttle heartbeat writes,
      // and check partner typing indicator from Redis in parallel.
      const [, shouldWriteHeartbeat, redisTypingVal] = await Promise.all([
        redis
          .set(activeSlotKey(userId), JSON.stringify({ sessionId: activeSession.id, slot: mySlot }), 60)
          .catch(() => null),
        redis.setNx(sessionHbKey(activeSession.id, mySlot), '1', 10).catch(() => true),
        redis.get(typingKey(activeSession.id, partnerSlot)).catch(() => null),
      ]);

      const useDelta =
        Boolean(afterIso) &&
        clientSessionId === activeSession.id &&
        !Number.isNaN(Date.parse(afterIso!));

      const updateFields: Partial<typeof strangerChatSessions.$inferInsert> =
        mySlot === 'A' ? { userALastSeenAt: now } : { userBLastSeenAt: now };

      const [, rows] = await Promise.all([
        shouldWriteHeartbeat
          ? db
              .update(strangerChatSessions)
              .set(updateFields)
              .where(eq(strangerChatSessions.id, activeSession.id))
          : Promise.resolve(),
        useDelta
          ? db.query.strangerChatMessages.findMany({
              where: and(
                eq(strangerChatMessages.sessionId, activeSession.id),
                gte(strangerChatMessages.createdAt, new Date(afterIso!)),
              ),
              orderBy: [asc(strangerChatMessages.createdAt)],
              limit: 100,
            })
          : db.query.strangerChatMessages.findMany({
              where: eq(strangerChatMessages.sessionId, activeSession.id),
              orderBy: [asc(strangerChatMessages.createdAt)],
              limit: 200,
            }),
      ]);

      const messages: SanitizedStrangerMessage[] = rows.map((m) => ({
        id: m.id,
        sender:
          m.senderSlot === 'system'
            ? 'system'
            : m.senderSlot === mySlot
            ? 'me'
            : 'stranger',
        messageText: m.messageText,
        aiModerationStatus: m.aiModerationStatus,
        createdAt: m.createdAt.toISOString(),
      }));

      return {
        state: 'active',
        livekitConfigured,
        session: buildSessionDto(activeSession, mySlot, now, Boolean(redisTypingVal)),
        messages,
        messagesDelta: useDelta,
      };
    }

    // 2. Check if waiting in queue
    const queueEntry = await db.query.strangerChatQueue.findFirst({
      where: eq(strangerChatQueue.userId, userId),
    });

    if (queueEntry) {
      const shouldWriteQueueHb = await redis
        .setNx(queueHbKey(queueEntry.id), '1', 10)
        .catch(() => true);

      if (shouldWriteQueueHb) {
        await db
          .update(strangerChatQueue)
          .set({ lastHeartbeatAt: now })
          .where(eq(strangerChatQueue.id, queueEntry.id));
      }

      // Safeguard against simultaneous queue inserts
      const match = await this.tryMatchUser(userId, queueEntry.topic);
      if (match.matched) {
        return this.getState(userId);
      }

      return {
        state: 'waiting',
        livekitConfigured,
        waiting: {
          topic: queueEntry.topic,
          queuedAt: queueEntry.createdAt.toISOString(),
        },
      };
    }

    // 3. Check if client's previous session just ended
    if (lastSessionId) {
      const ended = await db.query.strangerChatSessions.findFirst({
        where: and(
          eq(strangerChatSessions.id, lastSessionId),
          eq(strangerChatSessions.status, 'ended'),
          or(
            eq(strangerChatSessions.userAId, userId),
            eq(strangerChatSessions.userBId, userId),
          ),
        ),
      });

      if (ended) {
        const mySlot = getMySlot(ended, userId);
        const endedReason =
          ended.endedBy === 'timeout'
            ? 'timeout'
            : ended.endedBy && mySlot && ended.endedBy !== mySlot
            ? 'partner_left'
            : 'self_ended';

        return {
          state: 'ended',
          livekitConfigured,
          endedReason,
        };
      }
    }

    return { state: 'idle', livekitConfigured };
  },

  async sendMessage(userId: string, messageText: string) {
    await ensureStrangerChatTables();
    const session = await db.query.strangerChatSessions.findFirst({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
    });

    if (!session) {
      return { notFound: true as const };
    }

    const mySlot = getMySlot(session, userId);
    if (!mySlot) return { notFound: true as const };

    if (!session.piiUnlocked) {
      const piiCheck = detectPii(messageText);
      if (piiCheck.blocked) {
        return {
          piiBlocked: true as const,
          reason: piiCheck.reason ?? 'Personal contact details are blocked.',
        };
      }
    }

    const moderation = moderateStrangerMessage(messageText);
    const now = new Date();

    const [inserted] = await db
      .insert(strangerChatMessages)
      .values({
        sessionId: session.id,
        senderSlot: mySlot,
        messageText: messageText.trim(),
        aiModerationStatus: moderation.status,
      })
      .returning();

    const nextCountA = mySlot === 'A' ? session.messageCountA + 1 : session.messageCountA;
    const nextCountB = mySlot === 'B' ? session.messageCountB + 1 : session.messageCountB;

    const updateSet: Partial<typeof strangerChatSessions.$inferInsert> =
      mySlot === 'A'
        ? { messageCountA: nextCountA, userALastSeenAt: now, userATypingAt: null }
        : { messageCountB: nextCountB, userBLastSeenAt: now, userBTypingAt: null };

    await Promise.all([
      db
        .update(strangerChatSessions)
        .set(updateSet)
        .where(eq(strangerChatSessions.id, session.id)),
      redis.del(typingKey(session.id, mySlot)).catch(() => null),
    ]);

    return {
      message: {
        id: inserted.id,
        sender: 'me' as const,
        messageText: inserted.messageText,
        aiModerationStatus: inserted.aiModerationStatus,
        createdAt: inserted.createdAt.toISOString(),
      },
      crisisGuidance: moderation.crisisGuidance,
    };
  },

  async setTyping(userId: string): Promise<void> {
    // Fast path: use cached active session slot in Redis so typing causes zero Postgres queries.
    try {
      const cachedSlot = await redis.get(activeSlotKey(userId));
      if (cachedSlot) {
        const parsed = JSON.parse(cachedSlot) as { sessionId?: string; slot?: StrangerSlot };
        if (parsed.sessionId && (parsed.slot === 'A' || parsed.slot === 'B')) {
          await redis.set(typingKey(parsed.sessionId, parsed.slot), '1', 4);
          return;
        }
      }
    } catch {
      // Fall through to DB lookup.
    }

    await ensureStrangerChatTables();
    const session = await db.query.strangerChatSessions.findFirst({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
      columns: { id: true, userAId: true, userBId: true },
    });

    if (!session) return;
    const mySlot: StrangerSlot | null =
      session.userAId === userId ? 'A' : session.userBId === userId ? 'B' : null;
    if (!mySlot) return;

    await Promise.all([
      redis
        .set(activeSlotKey(userId), JSON.stringify({ sessionId: session.id, slot: mySlot }), 60)
        .catch(() => null),
      redis.set(typingKey(session.id, mySlot), '1', 4).catch(() => null),
    ]);
  },

  async requestCredentialShare(userId: string) {
    await ensureStrangerChatTables();
    const session = await db.query.strangerChatSessions.findFirst({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
    });

    if (!session) return { error: 'No active stranger session found.' };
    const mySlot = getMySlot(session, userId);
    if (!mySlot) return { error: 'No active stranger session found.' };

    if (session.piiUnlocked) {
      return { error: 'Credential sharing is already unlocked.' };
    }

    const myConsent = mySlot === 'A' ? session.userACredentialConsent : session.userBCredentialConsent;
    const partnerConsent =
      mySlot === 'A' ? session.userBCredentialConsent : session.userACredentialConsent;

    if (
      session.credentialPromptTriggeredAt &&
      ((myConsent === 'accepted' && partnerConsent === 'pending') ||
        (partnerConsent === 'accepted' && myConsent === 'pending'))
    ) {
      return { error: 'A credential sharing request is already pending.' };
    }

    await db
      .update(strangerChatSessions)
      .set({
        userACredentialConsent: mySlot === 'A' ? 'accepted' : 'pending',
        userBCredentialConsent: mySlot === 'B' ? 'accepted' : 'pending',
        credentialPromptTriggeredAt: new Date(),
      })
      .where(eq(strangerChatSessions.id, session.id));

    return { ok: true as const };
  },

  async respondCredentialConsent(userId: string, decision: 'accepted' | 'declined') {
    await ensureStrangerChatTables();
    const session = await db.query.strangerChatSessions.findFirst({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
    });

    if (!session) return { error: 'No active stranger chat session.' };
    const mySlot = getMySlot(session, userId);
    if (!mySlot) return { error: 'No active stranger chat session.' };

    const myConsent = mySlot === 'A' ? session.userACredentialConsent : session.userBCredentialConsent;
    const partnerConsent =
      mySlot === 'A' ? session.userBCredentialConsent : session.userACredentialConsent;

    if (
      !session.credentialPromptTriggeredAt ||
      partnerConsent !== 'accepted' ||
      myConsent !== 'pending'
    ) {
      return { error: 'No incoming credential sharing request to respond to.' };
    }

    if (decision === 'accepted') {
      await db
        .update(strangerChatSessions)
        .set({
          userACredentialConsent: 'accepted',
          userBCredentialConsent: 'accepted',
          piiUnlocked: true,
        })
        .where(eq(strangerChatSessions.id, session.id));

      await db.insert(strangerChatMessages).values({
        sessionId: session.id,
        senderSlot: 'system',
        messageText:
          'Both strangers agreed! Credential & contact sharing is now unlocked for this session.',
        aiModerationStatus: 'Approved',
      });

      return { ok: true as const, piiUnlocked: true, myConsent: 'accepted' as const };
    }

    await db
      .update(strangerChatSessions)
      .set({
        userACredentialConsent: 'pending',
        userBCredentialConsent: 'pending',
        credentialPromptTriggeredAt: null,
        piiUnlocked: false,
      })
      .where(eq(strangerChatSessions.id, session.id));

    await db.insert(strangerChatMessages).values({
      sessionId: session.id,
      senderSlot: 'system',
      messageText:
        'Credential sharing request was declined. Strict PII protection remains active.',
      aiModerationStatus: 'Approved',
    });

    return { ok: true as const, piiUnlocked: false, myConsent: 'declined' as const };
  },

  async requestAudioCall(userId: string) {
    await ensureStrangerChatTables();
    if (!isLiveKitConfigured()) {
      return { error: 'Audio calling is not configured on this server.' };
    }

    const session = await db.query.strangerChatSessions.findFirst({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
    });

    if (!session) return { error: 'No active stranger session found.' };
    const mySlot = getMySlot(session, userId);
    if (!mySlot) return { error: 'No active stranger session found.' };

    if (session.audioCallStatus !== 'idle') {
      return { error: 'An audio call request or active call is already in progress.' };
    }

    await db
      .update(strangerChatSessions)
      .set({
        audioCallStatus: 'requested',
        audioCallRequestedBy: mySlot,
      })
      .where(eq(strangerChatSessions.id, session.id));

    return { ok: true as const };
  },

  async respondAudioCall(userId: string, decision: 'accepted' | 'declined') {
    await ensureStrangerChatTables();
    const session = await db.query.strangerChatSessions.findFirst({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
    });

    if (!session) return { error: 'No active stranger session found.' };
    const mySlot = getMySlot(session, userId);
    if (!mySlot) return { error: 'No active stranger session found.' };

    if (session.audioCallStatus !== 'requested' || session.audioCallRequestedBy === mySlot) {
      return { error: 'No incoming audio call request to respond to.' };
    }

    if (decision === 'accepted') {
      const roomName = `stranger-${crypto.randomUUID()}`;
      await db
        .update(strangerChatSessions)
        .set({
          audioCallStatus: 'active',
          audioRoomName: roomName,
          audioCallStartedAt: new Date(),
        })
        .where(eq(strangerChatSessions.id, session.id));

      await db.insert(strangerChatMessages).values({
        sessionId: session.id,
        senderSlot: 'system',
        messageText: 'Anonymous audio call started. Your IP address and profile remain hidden.',
        aiModerationStatus: 'Approved',
      });

      return { ok: true as const, status: 'active' as const };
    }

    await db
      .update(strangerChatSessions)
      .set({
        audioCallStatus: 'idle',
        audioCallRequestedBy: null,
        audioRoomName: null,
        audioCallStartedAt: null,
      })
      .where(eq(strangerChatSessions.id, session.id));

    await db.insert(strangerChatMessages).values({
      sessionId: session.id,
      senderSlot: 'system',
      messageText: 'Audio call request was declined.',
      aiModerationStatus: 'Approved',
    });

    return { ok: true as const, status: 'idle' as const };
  },

  async getAudioToken(userId: string) {
    await ensureStrangerChatTables();
    const session = await db.query.strangerChatSessions.findFirst({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
    });

    if (!session || session.audioCallStatus !== 'active' || !session.audioRoomName) {
      return { error: 'No active audio call in this session.' };
    }

    const mySlot = getMySlot(session, userId);
    if (!mySlot) return { error: 'Unauthorized.' };

    const alias = mySlot === 'A' ? session.aliasA : session.aliasB;
    const identity = `stranger-${mySlot.toLowerCase()}-${session.id.slice(0, 8)}`;

    return createStrangerAudioToken(session.audioRoomName, identity, alias);
  },

  async endAudioCall(userId: string) {
    await ensureStrangerChatTables();
    const session = await db.query.strangerChatSessions.findFirst({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
    });

    if (!session) return { ok: true as const };

    const roomToDelete = session.audioRoomName;
    const wasActiveOrRequested = session.audioCallStatus !== 'idle';

    await db
      .update(strangerChatSessions)
      .set({
        audioCallStatus: 'idle',
        audioCallRequestedBy: null,
        audioRoomName: null,
        audioCallStartedAt: null,
      })
      .where(eq(strangerChatSessions.id, session.id));

    if (wasActiveOrRequested) {
      await db.insert(strangerChatMessages).values({
        sessionId: session.id,
        senderSlot: 'system',
        messageText: 'Audio call ended. You can continue chatting by text.',
        aiModerationStatus: 'Approved',
      });
    }

    if (roomToDelete) {
      await deleteLiveKitRoom(roomToDelete);
    }

    return { ok: true as const };
  },

  async endSession(userId: string, _reason: 'self_ended' = 'self_ended'): Promise<{ topic: string | null }> {
    await ensureStrangerChatTables();
    const activeSessions = await db.query.strangerChatSessions.findMany({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
    });

    let lastTopic: string | null = null;
    for (const s of activeSessions) {
      lastTopic = s.topic;
      const mySlot = getMySlot(s, userId) ?? 'A';
      await db
        .update(strangerChatSessions)
        .set({
          status: 'ended',
          endedBy: mySlot,
          endedAt: new Date(),
          audioCallStatus: 'idle',
          audioCallRequestedBy: null,
          audioRoomName: null,
        })
        .where(eq(strangerChatSessions.id, s.id));

      await wipeSessionMessagesAndRoom(s);
      await Promise.all([
        redis.del(activeSlotKey(s.userAId)).catch(() => null),
        redis.del(activeSlotKey(s.userBId)).catch(() => null),
        redis.del(typingKey(s.id, 'A')).catch(() => null),
        redis.del(typingKey(s.id, 'B')).catch(() => null),
      ]);
    }

    await redis.del(activeSlotKey(userId)).catch(() => null);

    return { topic: lastTopic };
  },

  async nextStranger(userId: string): Promise<StrangerStateResponse> {
    const { topic } = await this.endSession(userId);
    return this.joinQueue(userId, topic);
  },

  async reportSession(
    userId: string,
    payload: { reason: string; details?: string; blockUser?: boolean; sessionId?: string },
  ) {
    await ensureStrangerChatTables();
    // Prefer active session; fall back to recently ended session if partner just disconnected
    let targetSession = await db.query.strangerChatSessions.findFirst({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
    });

    if (!targetSession && payload.sessionId) {
      targetSession = await db.query.strangerChatSessions.findFirst({
        where: and(
          eq(strangerChatSessions.id, payload.sessionId),
          or(
            eq(strangerChatSessions.userAId, userId),
            eq(strangerChatSessions.userBId, userId),
          ),
        ),
      });
    }

    if (!targetSession) {
      targetSession = await db.query.strangerChatSessions.findFirst({
        where: or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
        orderBy: [desc(strangerChatSessions.createdAt)],
      });
    }

    if (!targetSession) {
      return { error: 'No recent stranger session found to report.' };
    }

    const mySlot = getMySlot(targetSession, userId);
    if (!mySlot) return { error: 'Unauthorized.' };

    const partnerUserId = mySlot === 'A' ? targetSession.userBId : targetSession.userAId;

    const msgRows = await db.query.strangerChatMessages.findMany({
      where: eq(strangerChatMessages.sessionId, targetSession.id),
      orderBy: [asc(strangerChatMessages.createdAt)],
      limit: 200,
    });

    const snapshot: StrangerTranscriptEntry[] = msgRows.map((m) => ({
      senderSlot: m.senderSlot,
      messageText: m.messageText,
      createdAt: m.createdAt.toISOString(),
    }));

    await db.insert(strangerChatReports).values({
      sessionId: targetSession.id,
      reporterUserId: userId,
      reportedUserId: partnerUserId,
      reason: payload.reason,
      details: payload.details?.trim() || null,
      transcriptSnapshot: snapshot,
      status: 'open',
    });

    if (payload.blockUser !== false) {
      await db
        .insert(strangerChatBlocks)
        .values({
          blockerUserId: userId,
          blockedUserId: partnerUserId,
        })
        .onConflictDoNothing();
    }

    if (targetSession.status === 'active') {
      await db
        .update(strangerChatSessions)
        .set({
          status: 'ended',
          endedBy: mySlot,
          endedAt: new Date(),
          audioCallStatus: 'idle',
          audioCallRequestedBy: null,
          audioRoomName: null,
        })
        .where(eq(strangerChatSessions.id, targetSession.id));
    }

    await wipeSessionMessagesAndRoom(targetSession);

    return { ok: true as const };
  },
};
