import { NextRequest, NextResponse } from 'next/server';
import { listMedia } from '../../../lib/db/store';
import { mapMediaToTeaching } from '../../../lib/mappers/teaching';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const categoryId = searchParams.get('categoryId') || undefined;
    const mediaTypeParam = searchParams.get('mediaType');
    const mediaType =
      mediaTypeParam === 'audio' || mediaTypeParam === 'video'
        ? mediaTypeParam
        : undefined;
    const district = searchParams.get('district') || undefined;
    const search = searchParams.get('search') || undefined;

    const limitParam = Number(searchParams.get('limit') ?? '24');
    const offsetParam = Number(searchParams.get('offset') ?? '0');
    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(limitParam, 1), 100)
      : 24;
    const offset = Number.isFinite(offsetParam) ? Math.max(offsetParam, 0) : 0;

    const result = await listMedia({
      status: 'published',
      categoryId: categoryId === 'all' ? undefined : categoryId,
      mediaType,
      district: district === 'all' ? undefined : district,
      search,
      limit,
      offset,
    });

    return NextResponse.json({
      teachings: result.media.map(mapMediaToTeaching),
      total: result.total,
    });
  } catch (error: unknown) {
    console.error('Error listing public media:', error);
    const message =
      error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
