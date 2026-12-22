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
  type StrangerChatSession,
  type StrangerTranscriptEntry,
} from '@healer/db';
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
  endedReason?: 'partner_left' | 'timeout' | 'self_ended';
};

function getMySlot(session: StrangerChatSession, userId: string): StrangerSlot | null {
  if (session.userAId === userId) return 'A';
  if (session.userBId === userId) return 'B';
  return null;
}

function buildSessionDto(session: StrangerChatSession, mySlot: StrangerSlot, now: Date): StrangerSessionDto {
  const isA = mySlot === 'A';
  const partnerTypingAt = isA ? session.userBTypingAt : session.userATypingAt;
  const partnerTyping =
    Boolean(partnerTypingAt) && now.getTime() - (partnerTypingAt?.getTime() ?? 0) <= TYPING_ACTIVE_MS;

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

export const StrangerChatService = {
  /**
   * Removes stale queue waiters and closes abandoned active sessions
   * whose participants stopped polling past HEARTBEAT_STALE_MS.
   */
  async cleanupStaleState(): Promise<void> {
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
    await this.cleanupStaleState();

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
    await db.delete(strangerChatQueue).where(eq(strangerChatQueue.userId, userId));
  },

  async getState(userId: string, lastSessionId?: string): Promise<StrangerStateResponse> {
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

      const updateFields: Partial<typeof strangerChatSessions.$inferInsert> =
        mySlot === 'A' ? { userALastSeenAt: now } : { userBLastSeenAt: now };

      await db
        .update(strangerChatSessions)
        .set(updateFields)
        .where(eq(strangerChatSessions.id, activeSession.id));

      const rows = await db.query.strangerChatMessages.findMany({
        where: eq(strangerChatMessages.sessionId, activeSession.id),
        orderBy: [asc(strangerChatMessages.createdAt)],
        limit: 200,
      });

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
        session: buildSessionDto(activeSession, mySlot, now),
        messages,
      };
    }

    // 2. Check if waiting in queue
    const queueEntry = await db.query.strangerChatQueue.findFirst({
      where: eq(strangerChatQueue.userId, userId),
    });

    if (queueEntry) {
      await db
        .update(strangerChatQueue)
        .set({ lastHeartbeatAt: now })
        .where(eq(strangerChatQueue.id, queueEntry.id));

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

    await db
      .update(strangerChatSessions)
      .set(updateSet)
      .where(eq(strangerChatSessions.id, session.id));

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
    const session = await db.query.strangerChatSessions.findFirst({
      where: and(
        eq(strangerChatSessions.status, 'active'),
        or(
          eq(strangerChatSessions.userAId, userId),
          eq(strangerChatSessions.userBId, userId),
        ),
      ),
    });

    if (!session) return;
    const mySlot = getMySlot(session, userId);
    if (!mySlot) return;

    const now = new Date();
    await db
      .update(strangerChatSessions)
      .set(mySlot === 'A' ? { userATypingAt: now } : { userBTypingAt: now })
      .where(eq(strangerChatSessions.id, session.id));
  },

  async requestCredentialShare(userId: string) {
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
    }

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
