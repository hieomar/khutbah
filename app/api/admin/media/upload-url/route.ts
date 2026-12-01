import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '../../../../../lib/auth/session';
import { StorageService, generateStorageKey, validateMediaFile, AUDIO_UPLOAD_OPTIONS, VIDEO_UPLOAD_OPTIONS, THUMBNAIL_UPLOAD_OPTIONS } from '../../../../../lib/storage';

export async function POST(req: NextRequest) {
  try {
    // 1. Verify user session and permission
    await requirePermission('media.create');

    // 2. Parse request body
    const { folder, filename, fileSize, mimeType } = await req.json();

    if (!folder || !filename || !fileSize || !mimeType) {
      return NextResponse.json(
        { error: 'Missing required fields: folder, filename, fileSize, mimeType' },
        { status: 400 }
      );
    }

    // 3. Validate file
    const options =
      folder === 'audios'
        ? AUDIO_UPLOAD_OPTIONS
        : folder === 'videos'
        ? VIDEO_UPLOAD_OPTIONS
        : THUMBNAIL_UPLOAD_OPTIONS;

    const validation = validateMediaFile(fileSize, mimeType, options);

    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.error || 'File validation failed' },
        { status: 400 }
      );
    }

    // 4. Generate storage key
    const key = generateStorageKey(folder as any, filename);

    // 5. Generate presigned upload URL
    const uploadUrl = await StorageService.getSignedUploadUrl(key, mimeType);

    return NextResponse.json({
      uploadUrl,
      key,
    });
  } catch (error: any) {
    console.error('Error generating upload URL:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: error.status || 500 }
    );
  }
}
