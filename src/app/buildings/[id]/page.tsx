import { redirect, notFound } from 'next/navigation';
import { serverApiFetch } from '@/lib/server-api';
import { ApiError } from '@/lib/api-client';
import Building from './Building';
import { UUID, type BuildingDetail } from '../shared';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  try {
    const data = await serverApiFetch<BuildingDetail>(`/api/v1/buildings/${encodeURIComponent(id)}`);
    return <Building initial={data} />;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect('/login');
    notFound();
  }
}
