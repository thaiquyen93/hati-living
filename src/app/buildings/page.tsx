import { redirect, notFound } from 'next/navigation';
import { serverApiFetch } from '@/lib/server-api';
import { ApiError } from '@/lib/api-client';
import Buildings from './Buildings';
import type { BuildingList } from './shared';

export const dynamic = 'force-dynamic';

export default async function Page() {
  try {
    const data = await serverApiFetch<BuildingList>('/api/v1/buildings');
    return <Buildings initial={data} />;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect('/login');
    notFound();
  }
}
