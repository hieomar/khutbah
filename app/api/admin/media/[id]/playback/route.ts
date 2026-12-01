import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '../../../../../../lib/auth/session';
import { getMediaPlayback, getMediaById } from '../../../../../../lib/db/store';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Verify user session and permission
    const admin = await requirePermission('media.view');
    const { id } = await params;

    // 2. Fetch media item
    const media = await getMediaById(id);
    if (!media) {
      return NextResponse.json({ error: 'Media item not found' }, { status: 404 });
    }

    // 3. Verify mosque ownership if admin role is mosque
    if (admin.role === 'mosque' && media.mosqueId && media.mosqueId !== admin.mosqueId) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    // 4. Generate playback data (signed URLs)
    const playbackData = await getMediaPlayback(id);

    return NextResponse.json(playbackData);
  } catch (error: unknown) {
    console.error('Error generating admin playback URL:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    const status = (error as { status?: number }).status || 500;
    return NextResponse.json(
      { error: message },
      { status }
    );
  }
}
