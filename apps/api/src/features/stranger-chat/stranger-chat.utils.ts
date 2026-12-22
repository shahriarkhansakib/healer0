import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { logger } from '../../infra/lib/logger';

export const STRANGER_TOPICS = [
  'Anxiety Recovery',
  'Academic Pressure',
  'Sleep Improvement',
  'Stress Management',
  'Depression Support',
  'Just Vent',
] as const;

export const CREDENTIAL_UNLOCK_MIN_SECONDS = 120;
export const CREDENTIAL_UNLOCK_MIN_MESSAGES_EACH = 3;
export const AUDIO_WARMUP_MIN_TOTAL_MESSAGES = 4;
export const HEARTBEAT_STALE_MS = 30_000;
export const TYPING_ACTIVE_MS = 4_000;

const ADJECTIVES = [
  'Gentle', 'Calm', 'Mindful', 'Quiet', 'Patient', 'Peaceful',
  'Brave', 'Serene', 'Tranquil', 'Hopeful', 'Warm', 'Resilient',
  'Kind', 'Radiant', 'Steadfast', 'Compassionate',
];

const NOUNS = [
  'River', 'Sparrow', 'Lotus', 'Breeze', 'Otter', 'Willow',
  'Falcon', 'Harbor', 'Meadow', 'Robin', 'Pebble', 'Cedar',
  'Forest', 'Mountain', 'Cloud', 'Horizon',
];

const AVATAR_COLORS = [
  'emerald', 'sky', 'indigo', 'violet', 'amber', 'rose', 'teal', 'cyan',
];

export function generateDistinctPseudonyms(): {
  aliasA: string;
  colorA: string;
  aliasB: string;
  colorB: string;
} {
  const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)]!;
  const aliasA = `${pick(ADJECTIVES)} ${pick(NOUNS)}`;
  let aliasB = `${pick(ADJECTIVES)} ${pick(NOUNS)}`;
  while (aliasB === aliasA) {
    aliasB = `${pick(ADJECTIVES)} ${pick(NOUNS)}`;
  }

  const colorA = pick(AVATAR_COLORS);
  let colorB = pick(AVATAR_COLORS);
  while (colorB === colorA) {
    colorB = pick(AVATAR_COLORS);
  }

  return { aliasA, colorA, aliasB, colorB };
}

export type PiiDetectionResult = {
  blocked: boolean;
  category?: string;
  reason?: string;
};

/**
 * Blocks phone numbers, emails, external URLs/domains, and social handles
 * while PII protection is active (before both strangers mutually consent).
 */
export function detectPii(text: string): PiiDetectionResult {
  const normalized = text.trim();
  if (!normalized) return { blocked: false };

  // 1. Email addresses
  if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/i.test(normalized)) {
    return {
      blocked: true,
      category: 'email',
      reason: 'Email addresses are blocked while anonymous protection is active.',
    };
  }

  // 2. Bangladesh & international phone numbers (allowing spaces, dots, or hyphens)
  const bdPhoneRegex = /(?:\+?88[\s.-]?)?01[3-9](?:[\s.-]?\d){8}\b/;
  const intlPhoneRegex = /\+\d{1,3}[\s.-]?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/;
  const digitSequence = normalized.replace(/[^\d]/g, '');
  const hasLongDigits = /(?:\d[\s.-]?){9,}/.test(normalized) && digitSequence.length >= 9;

  if (bdPhoneRegex.test(normalized) || intlPhoneRegex.test(normalized) || hasLongDigits) {
    return {
      blocked: true,
      category: 'phone',
      reason: 'Phone numbers are blocked while anonymous protection is active.',
    };
  }

  // 3. URLs and common domains
  const urlRegex =
    /(?:https?:\/\/|www\.)\S+|\b[a-zA-Z0-9-]+\.(?:com|net|org|bd|me|io|gg|xyz|co|info|app|dev)(?:\/\S*)?\b/i;
  if (urlRegex.test(normalized)) {
    return {
      blocked: true,
      category: 'link',
      reason: 'Links and website URLs are blocked while anonymous protection is active.',
    };
  }

  // 4. Social media handles & off-platform contact cues
  const handleRegex = /(?:^|\s)@[a-zA-Z0-9_.]{3,}/;
  const socialPlatformRegex =
    /\b(?:facebook|fb\.com|instagram|insta|whatsapp|wa\.me|telegram|t\.me|snapchat|discord|imo|viber|messenger)\b/i;
  if (handleRegex.test(normalized) || socialPlatformRegex.test(normalized)) {
    return {
      blocked: true,
      category: 'social',
      reason:
        'Social media handles and off-platform contact links are blocked until both strangers agree to share credentials.',
    };
  }

  return { blocked: false };
}

/**
 * Deterministic crisis & self-harm check consistent with CommunityService.
 */
export function moderateStrangerMessage(text: string): {
  status: 'Approved' | 'Review';
  crisisGuidance?: string;
} {
  const crisisKeywords = [
    'kill myself',
    'end my life',
    'want to die',
    'suicide',
    'self-harm',
    'hurt myself',
    'overdose',
  ];

  const lower = text.toLowerCase();
  const hasCrisis = crisisKeywords.some((kw) => lower.includes(kw));

  if (hasCrisis) {
    return {
      status: 'Review',
      crisisGuidance:
        'If you or someone you know is struggling or in crisis, help is available. You can call Kaan Pete Roi (09612-119911), Shastho Batayon (16263), or National Emergency (999) immediately.',
    };
  }

  return { status: 'Approved' };
}

// ---------------------------------------------------------------------------
// LiveKit Cloud Helpers (Server-only)
// ---------------------------------------------------------------------------

function getLiveKitConfig() {
  const url = process.env.LIVEKIT_URL?.trim();
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  return { url, apiKey, apiSecret };
}

export function isLiveKitConfigured(): boolean {
  const { url, apiKey, apiSecret } = getLiveKitConfig();
  return Boolean(url && apiKey && apiSecret);
}

/**
 * Mints a short-lived audio-only LiveKit token using only ephemeral slot/alias.
 * Never embeds real userId, email, or name.
 */
export async function createStrangerAudioToken(
  roomName: string,
  participantIdentity: string,
  participantName: string,
): Promise<{ url: string; token: string; roomName: string }> {
  const { url, apiKey, apiSecret } = getLiveKitConfig();
  if (!url || !apiKey || !apiSecret) {
    throw new Error('LiveKit audio calling is not configured on this server.');
  }

  const at = new AccessToken(apiKey, apiSecret, {
    identity: participantIdentity,
    name: participantName,
    ttl: '1h',
  });

  at.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: false,
  });

  const token = await at.toJwt();
  return { url, token, roomName };
}

/**
 * Best-effort room teardown on LiveKit Cloud when an audio call or session ends.
 */
export async function deleteLiveKitRoom(roomName: string | null | undefined): Promise<void> {
  if (!roomName) return;
  const { url, apiKey, apiSecret } = getLiveKitConfig();
  if (!url || !apiKey || !apiSecret) return;

  try {
    const httpUrl = url.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://');
    const roomService = new RoomServiceClient(httpUrl, apiKey, apiSecret);
    await roomService.deleteRoom(roomName);
  } catch (err) {
    logger.warn({ err, roomName }, 'Failed to delete LiveKit room (may already be closed)');
  }
}
