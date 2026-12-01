import HomeClient from '../components/HomeClient';
import { CATEGORIES } from '../data/contentData';
import { listMedia, listPublicCategoryCounts } from '../lib/db/store';
import { mapMediaToTeaching } from '../lib/mappers/teaching';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [{ media }, categoryCounts] = await Promise.all([
    listMedia({ status: 'published', limit: 24 }),
    listPublicCategoryCounts(),
  ]);

  const initialTeachings = media.map(mapMediaToTeaching);
  const initialCategories = CATEGORIES.map((cat) => ({
    ...cat,
    itemCount: categoryCounts[cat.id] ?? 0,
  }));

  return (
    <HomeClient
      initialTeachings={initialTeachings}
      initialCategories={initialCategories}
    />
  );
}
