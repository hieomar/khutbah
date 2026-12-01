import { randomUUID } from 'node:crypto';
import { Storage } from '@google-cloud/storage';

export interface UploadValidationOptions {
  allowedMimeTypes: string[];
  maxSizeBytes: number;
}

export const AUDIO_UPLOAD_OPTIONS: UploadValidationOptions = {
  allowedMimeTypes: [
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/aac',
    'audio/m4a',
    'audio/mp4',
    'audio/ogg',
  ],
  maxSizeBytes: 150 * 1024 * 1024,
};

export const VIDEO_UPLOAD_OPTIONS: UploadValidationOptions = {
  allowedMimeTypes: [
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/x-matroska',
  ],
  maxSizeBytes: 500 * 1024 * 1024,
};

export const THUMBNAIL_UPLOAD_OPTIONS: UploadValidationOptions = {
  allowedMimeTypes: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
  ],
  maxSizeBytes: 10 * 1024 * 1024,
};

export type MediaFolder = 'audios' | 'videos' | 'thumbnails';

export interface StoredFileResult {
  key: string;
  url: string;
  sizeBytes: number;
  mimeType: string;
  filename: string;
}

const FOLDER_OPTIONS: Record<MediaFolder, UploadValidationOptions> = {
  audios: AUDIO_UPLOAD_OPTIONS,
  videos: VIDEO_UPLOAD_OPTIONS,
  thumbnails: THUMBNAIL_UPLOAD_OPTIONS,
};

// V4 signed URLs in GCS support a maximum expiry of 7 days (604,800 seconds)
const MAX_SIGNED_URL_EXPIRY_SECONDS = 7 * 24 * 60 * 60;

let storageInstance: Storage | null = null;

export function getStorageClient(): Storage {
  if (storageInstance) {
    return storageInstance;
  }

  const projectId = process.env.GCS_PROJECT_ID;
  const clientEmail = process.env.GCS_CLIENT_EMAIL;
  let privateKey = process.env.GCS_PRIVATE_KEY;

  if (projectId && clientEmail && privateKey) {
    // 1. Handle escaped newlines (common in .env files)
    privateKey = privateKey.replace(/\\n/g, '\n');

    // 2. Remove any accidental surrounding quotes
    if (privateKey.startsWith('"') && privateKey.endsWith('"')) {
      privateKey = privateKey.substring(1, privateKey.length - 1);
    }
    if (privateKey.startsWith("'") && privateKey.endsWith("'")) {
      privateKey = privateKey.substring(1, privateKey.length - 1);
    }

    storageInstance = new Storage({ keyFilename: 'lib/storage/key.json' });
  } else {
    // Falls back to Application Default Credentials (ADC) in GCP environments
    storageInstance = new Storage();
  }

  return storageInstance;
}

export function getBucketName(): string {
  const bucket = process.env.GCS_BUCKET_NAME;

  if (!bucket) {
    throw new Error('GCS_BUCKET_NAME is not configured');
  }

  return bucket;
}

export function validateMediaFile(
  fileSize: number,
  mimeType: string,
  options: UploadValidationOptions
): { valid: boolean; error?: string } {
  if (fileSize <= 0) {
    return { valid: false, error: 'File cannot be empty.' };
  }

  if (fileSize > options.maxSizeBytes) {
    const maxMb = Math.round(options.maxSizeBytes / (1024 * 1024));
    return {
      valid: false,
      error: `File size (${(fileSize / (1024 * 1024)).toFixed(
        1
      )} MB) exceeds the maximum limit of ${maxMb} MB.`,
    };
  }

  // Strip optional parameters like "; codecs=opus" before comparing
  const baseMime = mimeType.split(';')[0].trim().toLowerCase();

  if (!options.allowedMimeTypes.includes(baseMime)) {
    return {
      valid: false,
      error: `Invalid file format '${mimeType}'. Allowed formats: ${options.allowedMimeTypes.join(
        ', '
      )}`,
    };
  }

  return { valid: true };
}

export function generateStorageKey(
  folder: MediaFolder,
  originalFilename: string
): string {
  const lastDotIndex = originalFilename.lastIndexOf('.');
  const rawExt =
    lastDotIndex > 0 && lastDotIndex < originalFilename.length - 1
      ? originalFilename.slice(lastDotIndex + 1).toLowerCase()
      : '';

  const cleanExt = rawExt.replace(/[^a-z0-9]/g, '') || 'bin';

  return `media/${folder}/${Date.now()}-${randomUUID()}.${cleanExt}`;
}

export class StorageService {
  /**
   * Generates a V4 presigned GET URL for private media.
   */
  static async getSignedViewUrl(
    key: string,
    expiresIn = 3600
  ): Promise<string> {
    if (!key) {
      throw new Error('Storage object key is required');
    }
    if (expiresIn <= 0 || expiresIn > MAX_SIGNED_URL_EXPIRY_SECONDS) {
      throw new Error(
        `expiresIn must be between 1 and ${MAX_SIGNED_URL_EXPIRY_SECONDS} seconds`
      );
    }

    const storage = getStorageClient();
    const bucketName = getBucketName();

    const [url] = await storage
      .bucket(bucketName)
      .file(key)
      .getSignedUrl({
        version: 'v4',
        action: 'read',
        expires: Date.now() + expiresIn * 1000,
      });

    return url;
  }

  /**
   * Generates a V4 presigned PUT URL for direct client uploads.
   */
  static async getSignedUploadUrl(
    key: string,
    contentType: string,
    expiresIn = 3600
  ): Promise<string> {
    if (!key) {
      throw new Error('Storage object key is required');
    }
    if (expiresIn <= 0 || expiresIn > MAX_SIGNED_URL_EXPIRY_SECONDS) {
      throw new Error(
        `expiresIn must be between 1 and ${MAX_SIGNED_URL_EXPIRY_SECONDS} seconds`
      );
    }

    const storage = getStorageClient();
    const bucketName = getBucketName();

    const [url] = await storage
      .bucket(bucketName)
      .file(key)
      .getSignedUrl({
        version: 'v4',
        action: 'write',
        expires: Date.now() + expiresIn * 1000,
        contentType,
      });

    return url;
  }

  /**
   * Validates, uploads, and returns a temporary signed view URL for a media object.
   * Store `result.key` in your database rather than `result.url`, as the URL expires.
   */
  static async uploadFile(
    folder: MediaFolder,
    filename: string,
    fileSize: number,
    mimeType: string,
    body: Buffer | Uint8Array | string
  ): Promise<StoredFileResult> {
    if (!body || body.length === 0) {
      throw new Error('File body is required for upload');
    }

    const options = FOLDER_OPTIONS[folder];
    const validation = validateMediaFile(fileSize, mimeType, options);

    if (!validation.valid) {
      throw new Error(validation.error || 'File validation failed');
    }

    const key = generateStorageKey(folder, filename);
    const storage = getStorageClient();
    const bucketName = getBucketName();

    // Use resumable uploads for payloads larger than 5 MB
    const isLargeFile = fileSize > 5 * 1024 * 1024;

    await storage
      .bucket(bucketName)
      .file(key)
      .save(Buffer.isBuffer(body) ? body : Buffer.from(body), {
        contentType: mimeType,
        resumable: isLargeFile,
      });

    const url = await this.getSignedViewUrl(key);

    return {
      key,
      url,
      sizeBytes: fileSize,
      mimeType,
      filename,
    };
  }

  /**
   * Deletes a file from object storage.
   */
  static async deleteFile(key: string): Promise<void> {
    if (!key) {
      return;
    }

    const storage = getStorageClient();
    const bucketName = getBucketName();

    await storage
      .bucket(bucketName)
      .file(key)
      .delete({ ignoreNotFound: true });
  }
}
