import { redirect, notFound } from 'next/navigation';
import { serverApiFetch } from '@/lib/server-api';
import { ApiError, type AuthActor } from '@/lib/api-client';
import Display, { type DisplayData } from './Display';

export const dynamic = 'force-dynamic';

const DEFAULTS: DisplayData['defaults'] = {
  ctv: { address: 'street', building: true, unit: true, code: true, description: true, move_in: true },
  customer: { address: 'street', building: true, unit: false, code: true, description: true, move_in: true },
};

export default async function Page() {
  try {
    const me = await serverApiFetch<AuthActor>('/api/v1/auth/me');
    if (me.role !== 'admin') notFound();
    let saved: { value?: DisplayData['value']; rev?: number } | null = null;
    try {
      saved = await serverApiFetch<{ value?: DisplayData['value']; rev?: number }>('/api/v1/appearance?key=room_display');
    } catch { /* fall back to defaults */ }
    const val = saved?.value?.ctv && saved?.value?.customer ? saved.value : DEFAULTS;
    return <Display initial={{ value: val, defaults: DEFAULTS, rev: saved?.rev ?? 1, updated_at: null, updated_by: null }} />;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect('/login');
    notFound();
  }
}
