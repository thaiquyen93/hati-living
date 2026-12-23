import { redirect, notFound } from 'next/navigation';
import { serverApiFetch } from '@/lib/server-api';
import { ApiError } from '@/lib/api-client';
import Visits from './Visits';

export const dynamic = 'force-dynamic';
const UUID = /^([a-f0-9]{8})-([a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export default async function Page({ searchParams }: { searchParams: Promise<{ room?: string | string[]; ticket?: string | string[] }> }) {
  let data;
  try {
    data = await serverApiFetch<Parameters<typeof Visits>[0]['initial']>('/api/v1/visits');
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect('/login');
    notFound();
  }

  const { room: raw, ticket: rawTicket } = await searchParams;
  if (raw !== undefined && (typeof raw !== 'string' || !UUID.test(raw))) notFound();
  if (rawTicket !== undefined && (typeof rawTicket !== 'string' || !UUID.test(rawTicket))) notFound();
  const room = raw?.toLowerCase();
  const ticket = rawTicket?.toLowerCase();

  let label = '';
  if (room) {
    try {
      const r = await serverApiFetch<{ id: string; room_code?: string; room_name?: string; building_code?: string; unit_label?: string }>(
        `/api/v1/rooms/${encodeURIComponent(room)}`
      );
      label = [r.building_code, r.unit_label, r.room_code, r.room_name].filter(Boolean).join(' · ') || room;
    } catch {
      notFound();
    }
  }

  return <Visits key={(room || '') + '|' + (ticket || 'list')} initial={data} room={room} ticket={ticket} label={label} />;
}
