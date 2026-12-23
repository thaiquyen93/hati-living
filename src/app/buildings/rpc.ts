import { apiFetch } from '@/lib/api-client';
import { NETWORK_MESSAGE, propertyError } from '@/lib/hati-property.mjs';

export async function property<T>(op: string, data: Record<string, unknown> = {}): Promise<{ data: T | null; error: string }> {
  try {
    let res: unknown;
    switch (op) {
      case 'list': {
        const qs = new URLSearchParams();
        if (data.q) qs.set('q', String(data.q));
        if (data.archived) qs.set('archived', 'true');
        res = await apiFetch(`/api/v1/buildings${qs.toString() ? '?' + qs.toString() : ''}`);
        break;
      }
      case 'get':
        res = await apiFetch(`/api/v1/buildings/${encodeURIComponent(String(data.id))}`);
        break;
      case 'create':
        res = await apiFetch('/api/v1/buildings', { method: 'POST', body: JSON.stringify(data) });
        break;
      case 'update':
        res = await apiFetch(`/api/v1/buildings/${encodeURIComponent(String(data.id))}`, { method: 'PATCH', body: JSON.stringify(data) });
        break;
      case 'set_code':
        res = await apiFetch(`/api/v1/buildings/${encodeURIComponent(String(data.id))}/code`, {
          method: 'PATCH',
          body: JSON.stringify({ code: data.code }),
        });
        break;
      case 'rooms': {
        const qs = data.q ? `?q=${encodeURIComponent(String(data.q))}` : '';
        res = await apiFetch(`/api/v1/buildings/search-rooms${qs}`);
        break;
      }
      case 'move':
        res = await apiFetch(`/api/v1/buildings/${encodeURIComponent(String(data.building))}/rooms/move`, {
          method: 'POST',
          body: JSON.stringify({ force: Boolean(data.force), rooms: data.rooms }),
        });
        break;
      case 'link':
        res = await apiFetch(`/api/v1/buildings/${encodeURIComponent(String(data.building))}/rooms/move`, {
          method: 'POST',
          body: JSON.stringify({ force: true, rooms: [{ id: data.room, floor: data.floor ?? '', unit: data.unit ?? '' }] }),
        });
        res = { state: 'linked' };
        break;
      case 'unlink':
        res = await apiFetch(`/api/v1/buildings/${encodeURIComponent(String(data.building))}/rooms/${encodeURIComponent(String(data.room))}/unlink`, {
          method: 'POST',
        });
        break;
      case 'suggest':
        res = await apiFetch('/api/v1/buildings/suggestions');
        break;
      case 'duplicates':
        res = await apiFetch('/api/v1/buildings/duplicates');
        break;
      case 'archive':
      case 'restore':
        res = await apiFetch(`/api/v1/buildings/${encodeURIComponent(String(data.id))}/archive`, {
          method: 'POST',
          body: JSON.stringify({ archived: op === 'archive' }),
        });
        break;
      case 'display_get':
        res = await apiFetch('/api/v1/appearance?key=room_display');
        break;
      case 'display_set':
        res = await apiFetch('/api/v1/appearance?key=room_display', {
          method: 'PUT',
          body: JSON.stringify({ value: data.value ?? data }),
        });
        break;
      default:
        res = { ok: true };
    }
    return { data: res as T, error: '' };
  } catch (err) {
    const code = (err as { code?: string; message?: string })?.code ?? (err as { message?: string })?.message ?? '';
    return { data: null, error: code === 'backend_unavailable' ? NETWORK_MESSAGE : propertyError({ message: code }) };
  }
}

export const property2 = <T,>(op: string, data: Record<string, unknown> = {}) => property<T>(op, data);
