import type { MediaItemData } from '../db/store';
import type { CategoryId, MediaType, Teaching } from '../../types/content';

const VALID_LANGUAGES: Teaching['language'][] = [
  'Chichewa',
  'English',
  'Arabic',
  'Chichewa / English',
];

function normalizeLanguage(language: string): Teaching['language'] {
  if (VALID_LANGUAGES.includes(language as Teaching['language'])) {
    return language as Teaching['language'];
  }
  return 'Chichewa / English';
}

export function mapMediaToTeaching(item: MediaItemData): Teaching {
  const formattedDate = new Date(item.createdAt).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return {
    id: item.id,
    title: item.title,
    speaker: item.speaker,
    speakerTitle: item.speakerTitle,
    categoryId: item.categoryId as CategoryId,
    categoryLabel: item.categoryLabel,
    mediaType: item.mediaType as MediaType,
    duration: item.duration,
    durationSeconds: item.durationSeconds,
    date: formattedDate,
    location: item.location,
    district: item.district,
    language: normalizeLanguage(item.language),
    description: item.description,
    keyTakeaways: item.keyTakeaways ?? [],
    isFeatured: item.isFeatured,
  };
}
