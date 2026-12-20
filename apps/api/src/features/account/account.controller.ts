import type { Context } from 'hono';
import { z } from 'zod';
import type { AuthVariables } from '../../infra/middleware/auth';
import { AccountService } from './account.service';
import { uploadProfileAvatar } from '../../infra/lib/cloudinary';
import { logger } from '../../infra/lib/logger';

const UpdateProfileSchema = z.object({
  fullName: z.string().min(1).max(255).optional(),
  phone: z.string().max(20).optional(),
  dateOfBirth: z.string().optional(),
  gender: z.string().max(50).optional(),
  occupation: z.string().max(100).optional(),
  country: z.string().max(100).optional(),
  language: z.string().max(10).optional(),
  profileImage: z.string().url().optional(),
});

const UpdatePreferencesSchema = z.object({
  aiMemoryEnabled: z.boolean().optional(),
  moodTrackingEnabled: z.boolean().optional(),
  anonymousMode: z.boolean().optional(),
  notificationEnabled: z.boolean().optional(),
});

export const AccountController = {
  async getProfile(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      const data = await AccountService.getProfile(user.id);
      return c.json(data, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'AccountController.getProfile failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async updateProfile(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    const rawBody = await c.req.json().catch(() => null);
    const parsed = UpdateProfileSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Bad Request', message: parsed.error.flatten().fieldErrors }, 400);
    }

    try {
      const updated = await AccountService.updateProfile(user.id, parsed.data);
      return c.json(updated, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'AccountController.updateProfile failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async uploadAvatar(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      const formData = await c.req.formData();
      const rawFile = formData.get('file');
      if (!(rawFile instanceof File)) {
        return c.json(
          { error: 'Bad Request', message: 'Image file is required in the "file" field.' },
          400
        );
      }

      const roleFolder =
        user.role === 'doctor'
          ? 'doctor'
          : user.role === 'patient'
            ? 'patient'
            : 'user';

      const uploaded = await uploadProfileAvatar(user.id, roleFolder, rawFile);
      await AccountService.updateAvatar(user.id, uploaded.imageUrl);

      return c.json(
        {
          imageUrl: uploaded.imageUrl,
          provider: uploaded.provider,
        },
        200
      );
    } catch (err: unknown) {
      logger.error({ err, userId: user.id }, 'AccountController.uploadAvatar failed');
      const message = err instanceof Error ? err.message : 'Failed to upload profile picture.';
      const status =
        message.includes('size limit') || message.includes('valid image') ? 400 : 500;
      return c.json({ error: status === 400 ? 'Bad Request' : 'Upload Failed', message }, status);
    }
  },

  async removeAvatar(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      await AccountService.updateAvatar(user.id, null);
      return c.json({ imageUrl: null }, 200);
    } catch (err: unknown) {
      logger.error({ err, userId: user.id }, 'AccountController.removeAvatar failed');
      const message = err instanceof Error ? err.message : 'Failed to remove profile picture.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async getPreferences(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    try {
      const data = await AccountService.getPreferences(user.id);
      return c.json(data, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'AccountController.getPreferences failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },

  async updatePreferences(c: Context<{ Variables: AuthVariables }>) {
    const user = c.get('user');
    const rawBody = await c.req.json().catch(() => null);
    const parsed = UpdatePreferencesSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Bad Request', message: parsed.error.flatten().fieldErrors }, 400);
    }

    try {
      const updated = await AccountService.updatePreferences(user.id, parsed.data);
      return c.json(updated, 200);
    } catch (err: unknown) {
      logger.error({ err }, 'AccountController.updatePreferences failed');
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      return c.json({ error: 'Internal Server Error', message }, 500);
    }
  },
};
