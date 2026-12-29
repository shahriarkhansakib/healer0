import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { users } from './auth';

export const communityGroups = pgTable('community_groups', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  groupName: text('group_name').notNull(),
  topic: text('topic').notNull(), // 'Anxiety Recovery', 'Academic Pressure', 'Sleep Improvement', etc.
  description: text('description'),
  avatarEmoji: text('avatar_emoji').default('💬'),
  anonymousAllowed: boolean('anonymous_allowed').default(true).notNull(),
  requiresApproval: boolean('requires_approval').default(false).notNull(),
  isHidden: boolean('is_hidden').default(false).notNull(),
  isInviteOnly: boolean('is_invite_only').default(false).notNull(),
  inviteCode: text('invite_code').unique().$defaultFn(() => crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()),
  creatorId: text('creator_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow().notNull().$onUpdate(() => new Date()),
});

export const communityGroupMembers = pgTable('community_group_members', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  groupId: text('group_id').notNull().references(() => communityGroups.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  anonymousName: text('anonymous_name'),
  avatarColor: text('avatar_color'),
  joinedDate: timestamp('joined_date', { mode: 'date' }).defaultNow().notNull(),
  memberStatus: text('member_status').default('Active').notNull(), // 'Active', 'Pending', 'Left', 'Blocked', 'Rejected'
  role: text('role').default('member').notNull(), // 'admin', 'member'
  createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow().notNull().$onUpdate(() => new Date()),
});

export const communityMessages = pgTable(
  'community_messages',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    groupId: text('group_id').notNull().references(() => communityGroups.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    anonymousName: text('anonymous_name').notNull().default('Anonymous Member'),
    avatarColor: text('avatar_color').default('sky').notNull(),
    messageText: text('message_text').notNull(),
    messageType: text('message_type').default('text').notNull(), // 'text', 'system'
    replyToId: text('reply_to_id'),
    replyToText: text('reply_to_text'),
    replyToSender: text('reply_to_sender'),
    aiModerationStatus: text('ai_moderation_status').default('Approved').notNull(), // 'Approved', 'Review', 'Blocked'
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (table) => ({
    groupCreatedIdx: index('community_messages_group_created_idx').on(table.groupId, table.createdAt),
  }),
);

export type CommunityGroup = typeof communityGroups.$inferSelect;
export type NewCommunityGroup = typeof communityGroups.$inferInsert;
export type CommunityGroupMember = typeof communityGroupMembers.$inferSelect;
export type NewCommunityGroupMember = typeof communityGroupMembers.$inferInsert;
export type CommunityMessage = typeof communityMessages.$inferSelect;
export type NewCommunityMessage = typeof communityMessages.$inferInsert;

// ---------------------------------------------------------------------------
// 1-on-1 Anonymous Stranger Chat (twostrangers.bd inspired)
// ---------------------------------------------------------------------------

export const strangerChatQueue = pgTable(
  'stranger_chat_queue',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id').notNull().unique().references(() => users.id, { onDelete: 'cascade' }),
    topic: text('topic'), // null = pure random matching
    status: text('status').default('waiting').notNull(), // 'waiting' | 'matched'
    lastHeartbeatAt: timestamp('last_heartbeat_at', { mode: 'date' }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (table) => ({
    matchIdx: index('stranger_chat_queue_match_idx').on(table.status, table.topic, table.createdAt),
    heartbeatIdx: index('stranger_chat_queue_heartbeat_idx').on(table.lastHeartbeatAt),
  }),
);

export const strangerChatSessions = pgTable(
  'stranger_chat_sessions',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    userAId: text('user_a_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    userBId: text('user_b_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    aliasA: text('alias_a').notNull(),
    aliasB: text('alias_b').notNull(),
    avatarColorA: text('avatar_color_a').default('sky').notNull(),
    avatarColorB: text('avatar_color_b').default('emerald').notNull(),
    topic: text('topic'),
    status: text('status').default('active').notNull(), // 'active' | 'ended'
    endedBy: text('ended_by'), // 'A' | 'B' | 'timeout' | null
    endedAt: timestamp('ended_at', { mode: 'date' }),
    userALastSeenAt: timestamp('user_a_last_seen_at', { mode: 'date' }).defaultNow().notNull(),
    userBLastSeenAt: timestamp('user_b_last_seen_at', { mode: 'date' }).defaultNow().notNull(),
    userATypingAt: timestamp('user_a_typing_at', { mode: 'date' }),
    userBTypingAt: timestamp('user_b_typing_at', { mode: 'date' }),
    messageCountA: integer('message_count_a').default(0).notNull(),
    messageCountB: integer('message_count_b').default(0).notNull(),
    credentialPromptTriggeredAt: timestamp('credential_prompt_triggered_at', { mode: 'date' }),
    userACredentialConsent: text('user_a_credential_consent').default('pending').notNull(), // 'pending' | 'accepted' | 'declined'
    userBCredentialConsent: text('user_b_credential_consent').default('pending').notNull(), // 'pending' | 'accepted' | 'declined'
    piiUnlocked: boolean('pii_unlocked').default(false).notNull(),
    audioCallStatus: text('audio_call_status').default('idle').notNull(), // 'idle' | 'requested' | 'active'
    audioCallRequestedBy: text('audio_call_requested_by'), // 'A' | 'B' | null
    audioRoomName: text('audio_room_name'),
    audioCallStartedAt: timestamp('audio_call_started_at', { mode: 'date' }),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (table) => ({
    statusUserAIdx: index('stranger_chat_sessions_user_a_idx').on(table.status, table.userAId),
    statusUserBIdx: index('stranger_chat_sessions_user_b_idx').on(table.status, table.userBId),
  }),
);

export const strangerChatMessages = pgTable(
  'stranger_chat_messages',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    sessionId: text('session_id').notNull().references(() => strangerChatSessions.id, { onDelete: 'cascade' }),
    senderSlot: text('sender_slot').notNull(), // 'A' | 'B' | 'system'
    messageText: text('message_text').notNull(),
    aiModerationStatus: text('ai_moderation_status').default('Approved').notNull(), // 'Approved' | 'Review'
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    sessionCreatedIdx: index('stranger_chat_messages_session_created_idx').on(table.sessionId, table.createdAt),
  }),
);

export const strangerChatBlocks = pgTable(
  'stranger_chat_blocks',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    blockerUserId: text('blocker_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    blockedUserId: text('blocked_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    pairIdx: uniqueIndex('stranger_chat_blocks_pair_idx').on(table.blockerUserId, table.blockedUserId),
  }),
);

export type StrangerTranscriptEntry = {
  senderSlot: string;
  messageText: string;
  createdAt: string;
};

export const strangerChatReports = pgTable('stranger_chat_reports', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  sessionId: text('session_id'),
  reporterUserId: text('reporter_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  reportedUserId: text('reported_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  reason: text('reason').notNull(),
  details: text('details'),
  transcriptSnapshot: jsonb('transcript_snapshot').$type<StrangerTranscriptEntry[]>().notNull(),
  status: text('status').default('open').notNull(), // 'open' | 'reviewed' | 'resolved'
  createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow().notNull().$onUpdate(() => new Date()),
});

export type StrangerChatQueue = typeof strangerChatQueue.$inferSelect;
export type NewStrangerChatQueue = typeof strangerChatQueue.$inferInsert;
export type StrangerChatSession = typeof strangerChatSessions.$inferSelect;
export type NewStrangerChatSession = typeof strangerChatSessions.$inferInsert;
export type StrangerChatMessage = typeof strangerChatMessages.$inferSelect;
export type NewStrangerChatMessage = typeof strangerChatMessages.$inferInsert;
export type StrangerChatBlock = typeof strangerChatBlocks.$inferSelect;
export type NewStrangerChatBlock = typeof strangerChatBlocks.$inferInsert;
export type StrangerChatReport = typeof strangerChatReports.$inferSelect;
export type NewStrangerChatReport = typeof strangerChatReports.$inferInsert;
