import { createHash } from 'crypto';
import { logger } from './logger';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export interface AvatarUploadResult {
  imageUrl: string;
  provider: 'cloudinary' | 'inline-fallback';
  publicId?: string;
}

export function isCloudinaryConfigured(): boolean {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  return Boolean(
    cloudName &&
      cloudName !== 'your-cloudinary-cloud-name' &&
      apiKey &&
      apiKey !== 'your-cloudinary-api-key' &&
      apiSecret &&
      apiSecret !== 'your-cloudinary-api-secret'
  );
}

/**
 * Generates a Cloudinary SHA-1 signature for authenticated server-side uploads.
 * Parameters must be sorted alphabetically and joined as `key=value&...` + apiSecret.
 */
function signCloudinaryParams(
  params: Record<string, string>,
  apiSecret: string
): string {
  const sorted = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');

  return createHash('sha1')
    .update(`${sorted}${apiSecret}`)
    .digest('hex');
}

/**
 * Uploads a patient or psychologist profile picture to Cloudinary using server-side
 * signed upload credentials (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`).
 * Falls back to a base64 data URL in local dev when Cloudinary secrets are not configured yet.
 */
export async function uploadProfileAvatar(
  userId: string,
  roleFolder: 'patient' | 'doctor' | 'user',
  file: File
): Promise<AvatarUploadResult> {
  const contentType = file.type || '';
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    throw new Error('Please upload a valid image file (JPEG, PNG, WebP, or GIF).');
  }

  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error('Profile picture exceeds the 5 MB size limit.');
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const base64DataUri = `data:${contentType};base64,${buffer.toString('base64')}`;

  if (isCloudinaryConfigured()) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME!.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY!.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET!.trim();
    const baseFolder = (process.env.CLOUDINARY_UPLOAD_FOLDER || 'healer/avatars').replace(
      /^\/+|\/+$/g,
      ''
    );

    const folder = `${baseFolder}/${roleFolder}`;
    const publicId = `avatar_${userId}`;
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const transformation = 'c_thumb,g_face,z_0.75,w_512,h_512,q_auto,f_auto';

    const paramsToSign: Record<string, string> = {
      folder,
      overwrite: 'true',
      public_id: publicId,
      timestamp,
      transformation,
    };

    const signature = signCloudinaryParams(paramsToSign, apiSecret);

    const formData = new FormData();
    formData.append('file', base64DataUri);
    formData.append('api_key', apiKey);
    formData.append('timestamp', timestamp);
    formData.append('folder', folder);
    formData.append('public_id', publicId);
    formData.append('overwrite', 'true');
    formData.append('transformation', transformation);
    formData.append('signature', signature);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      {
        method: 'POST',
        body: formData,
      }
    );

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      logger.error(
        { status: response.status, errBody },
        'Cloudinary avatar upload failed'
      );
      throw new Error('Cloudinary upload failed. Please verify your Cloudinary credentials.');
    }

    const json = (await response.json()) as {
      secure_url?: string;
      public_id?: string;
    };

    if (!json.secure_url) {
      throw new Error('Cloudinary did not return an image URL.');
    }

    return {
      imageUrl: json.secure_url,
      provider: 'cloudinary',
      publicId: json.public_id,
    };
  }

  logger.warn(
    'Cloudinary secrets not configured; storing profile avatar using inline dev fallback.'
  );
  return {
    imageUrl: base64DataUri,
    provider: 'inline-fallback',
  };
}
