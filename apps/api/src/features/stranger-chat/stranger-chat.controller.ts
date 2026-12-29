import type { Context } from 'hono';
import { z } from 'zod';
import type { AuthVariables } from '../../infra/middleware/auth';
import { logger } from '../../infra/lib/logger';
import { StrangerChatService } from './stranger-chat.service';

const JoinQueueSchema = z.object({
  topic: z.string().max(100).nullable().optional(),
});

const SendMessageSchema = z.object({
  messageText: z.string().min(1).max(2000),
});

const DecisionSchema = z.object({
  decision: z.enum(['accepted', 'declined']),
});

const ReportSchema = z.object({
  reason: z.string().min(2).max(120),
  details: z.string().max(1000).optional(),
  blockUser: z.boolean().optional(),
  sessionId: z.string().optional(),
});

export const StrangerChatController = {
  async getState(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    const lastSessionId = c.req.query('lastSessionId');
    const after = c.req.query('after');
    const sessionId = c.req.query('sessionId');
    try {
      const state = await StrangerChatService.getState(user.id, lastSessionId, after, sessionId);
      return c.json(state, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.getState failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async joinQueue(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    const rawBody = await c.req.json().catch(() => ({}));
    const parsed = JoinQueueSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Bad Request', message: parsed.error.flatten().fieldErrors }, 400);
    }
    try {
      const state = await StrangerChatService.joinQueue(user.id, parsed.data.topic);
      return c.json(state, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.joinQueue failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async leaveQueue(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      await StrangerChatService.leaveQueue(user.id);
      return c.json({ ok: true }, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.leaveQueue failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async sendMessage(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    const rawBody = await c.req.json().catch(() => null);
    const parsed = SendMessageSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Bad Request', message: 'Message cannot be empty.' }, 400);
    }
    try {
      const result = await StrangerChatService.sendMessage(user.id, parsed.data.messageText);
      if ('notFound' in result) {
        return c.json({ error: 'Not Found', message: 'No active stranger chat session.' }, 404);
      }
      if ('piiBlocked' in result) {
        return c.json({ error: 'PII_BLOCKED', message: result.reason }, 400);
      }
      return c.json(result, 201);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.sendMessage failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async setTyping(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      await StrangerChatService.setTyping(user.id);
      return c.json({ ok: true }, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.setTyping failed');
      return c.json({ error: 'Internal Server Error', message: 'Failed to update typing state.' }, 500);
    }
  },

  async requestCredentialShare(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      const result = await StrangerChatService.requestCredentialShare(user.id);
      if ('error' in result) {
        return c.json({ error: 'Bad Request', message: result.error }, 400);
      }
      return c.json(result, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.requestCredentialShare failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async respondCredentialConsent(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    const rawBody = await c.req.json().catch(() => null);
    const parsed = DecisionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Bad Request', message: 'Invalid consent decision.' }, 400);
    }
    try {
      const result = await StrangerChatService.respondCredentialConsent(user.id, parsed.data.decision);
      if ('error' in result) {
        return c.json({ error: 'Bad Request', message: result.error }, 400);
      }
      return c.json(result, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.respondCredentialConsent failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async requestAudioCall(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      const result = await StrangerChatService.requestAudioCall(user.id);
      if ('error' in result) {
        return c.json({ error: 'Bad Request', message: result.error }, 400);
      }
      return c.json(result, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.requestAudioCall failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async respondAudioCall(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    const rawBody = await c.req.json().catch(() => null);
    const parsed = DecisionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Bad Request', message: 'Invalid audio call decision.' }, 400);
    }
    try {
      const result = await StrangerChatService.respondAudioCall(user.id, parsed.data.decision);
      if ('error' in result) {
        return c.json({ error: 'Bad Request', message: result.error }, 400);
      }
      return c.json(result, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.respondAudioCall failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async getAudioToken(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      const result = await StrangerChatService.getAudioToken(user.id);
      if ('error' in result) {
        return c.json({ error: 'Bad Request', message: result.error }, 400);
      }
      return c.json(result, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.getAudioToken failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async endAudioCall(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      const result = await StrangerChatService.endAudioCall(user.id);
      return c.json(result, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.endAudioCall failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async nextStranger(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      const state = await StrangerChatService.nextStranger(user.id);
      return c.json(state, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.nextStranger failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async endSession(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      await StrangerChatService.endSession(user.id);
      return c.json({ ok: true }, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.endSession failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async reportSession(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    const rawBody = await c.req.json().catch(() => null);
    const parsed = ReportSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Bad Request', message: 'Please provide a valid report reason.' }, 400);
    }
    try {
      const result = await StrangerChatService.reportSession(user.id, parsed.data);
      if ('error' in result) {
        return c.json({ error: 'Bad Request', message: result.error }, 400);
      }
      return c.json(result, 201);
    } catch (err: unknown) {
      logger.error({ err }, 'StrangerChatController.reportSession failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },
};
