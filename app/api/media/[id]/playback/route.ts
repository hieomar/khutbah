import { NextRequest, NextResponse } from 'next/server';
import { getMediaPlayback, getMediaById } from '../../../../../lib/db/store';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // 1. Fetch media item
    const media = await getMediaById(id);
    if (!media) {
      return NextResponse.json({ error: 'Media item not found' }, { status: 404 });
    }

    // 2. Ensure media is published for public access
    if (media.status !== 'published') {
      return NextResponse.json({ error: 'This recording is not yet available publicly' }, { status: 403 });
    }

    // 3. Generate playback data (signed URLs)
    const playbackData = await getMediaPlayback(id);

    return NextResponse.json(playbackData);
  } catch (error: unknown) {
    console.error('Error generating public playback URL:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
