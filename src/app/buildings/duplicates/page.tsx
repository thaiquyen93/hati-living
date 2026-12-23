import { redirect, notFound } from 'next/navigation';
import { serverApiFetch } from '@/lib/server-api';
import { ApiError, type AuthActor } from '@/lib/api-client';
import Duplicates, { type DuplicateData } from './Duplicates';

export const dynamic = 'force-dynamic';

export default async function Page() {
  try {
    const me = await serverApiFetch<AuthActor>('/api/v1/auth/me');
    if (me.role !== 'admin') notFound();
    let data: DuplicateData = { unit: [], listing: [] };
    try {
      data = await serverApiFetch<DuplicateData>('/api/v1/buildings/duplicates');
    } catch { /* show empty gracefully */ }
    return <Duplicates data={data} />;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect('/login');
    notFound();
  }
}
