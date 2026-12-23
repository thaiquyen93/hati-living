import { redirect, notFound } from 'next/navigation';
import { serverApiFetch } from '@/lib/server-api';
import { ApiError, type AuthActor } from '@/lib/api-client';
import Suggestions, { type SuggestData } from './Suggestions';

export const dynamic = 'force-dynamic';

export default async function Page() {
  try {
    const me = await serverApiFetch<AuthActor>('/api/v1/auth/me');
    if (me.role !== 'admin') notFound();
    let initial: SuggestData = { total_groups: 0, total_rooms: 0, groups: [] };
    try {
      initial = await serverApiFetch<SuggestData>('/api/v1/buildings/suggestions');
    } catch { /* show empty gracefully */ }
    return <Suggestions initial={initial} />;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect('/login');
    notFound();
  }
}
