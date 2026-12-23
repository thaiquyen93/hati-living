import { apiFetch } from '@/lib/api-client';
import { isRoomMediaRef, roomImageRefs } from '@/lib/livo-room-media';
import { effectiveRoomPrice } from '../../../components/hati-room/similar-room-ranking';
import { canonicalDesign as staffCanonicalDesign } from './staff-design';

export type Room = {
  id: string;
  room_code?: string | null;
  room_name: string;
  address: string | null;
  price: number;
  discount_price?: number | string | null;
  area: number | null;
  design: string | null;
  move_in_time: string | null;
  images: string[] | null;
  video_url: string | null;
  description: string | null;
  district?: string | null;
  ward?: string | null;
  street?: string | null;
  building?: { id: string; name: string; code?: string | null; floor?: number | null; unit?: string | null } | null;
};

type ApiRoomItem = {
  id: string;
  room_code?: string | null;
  room_name: string;
  price: number;
  discount_price?: number | string | null;
  area: number | null;
  design: string | null;
  move_in_time: string | null;
  images: string[] | null;
  video_url: string | null;
  description: string | null;
  city?: string | null;
  district?: string | null;
  ward?: string | null;
  street?: string | null;
  building_id?: string | null;
  building_code?: string | null;
  building_name?: string | null;
  floor?: number | null;
  unit_label?: string | null;
};

export const normalize = (s: string | null | undefined) =>
  (s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();

export function kind(s: string | null) {
  return staffCanonicalDesign(s);
}

export const immediate = (s: string | null) => ['o ngay', 'vao o ngay'].includes(normalize(s));
export const money = (n: number) => (Number.isFinite(n) ? n.toLocaleString('vi-VN') + ' ₫' : 'Chưa cập nhật');

export async function loadStaffRooms() {
  const raw = await apiFetch<ApiRoomItem[]>('/api/v1/rooms?status=available&approval=approved');
  const rows = (Array.isArray(raw) ? raw : []).map((r): Room => {
    const address = [r.street, r.ward, r.district, r.city].filter(Boolean).join(', ') || r.building_name || null;
    return {
      id: r.id,
      room_code: r.room_code ?? null,
      room_name: r.room_name,
      address,
      price: Number(r.price),
      discount_price: r.discount_price == null ? null : Number(r.discount_price),
      area: r.area == null ? null : Number(r.area),
      design: r.design ?? null,
      move_in_time: r.move_in_time ?? null,
      images: roomImageRefs(r.images),
      video_url: isRoomMediaRef(r.video_url) ? r.video_url : null,
      description: r.description ?? null,
      district: r.district ?? null,
      ward: r.ward ?? null,
      street: r.street ?? null,
      building: r.building_id && r.building_name
        ? { id: r.building_id, name: r.building_name, code: r.building_code ?? null, floor: r.floor ?? null, unit: r.unit_label ?? null }
        : null,
    };
  });
  return { rooms: rows, extended: true };
}

export type Filters = { q: string; district: string; ward: string; kind: string; min: string; max: string; area: string; immediate: boolean; sort: string; favorites: boolean };
export const defaults: Filters = { q: '', district: '', ward: '', kind: '', min: '', max: '', area: '', immediate: false, sort: 'newest', favorites: false };

export function filterRooms(rooms: Room[], f: Filters, fav: string[]) {
  return rooms
    .filter(r => {
      const text = normalize([r.room_code, r.room_name, r.address, r.district, r.ward, r.street, r.id, kind(r.design), r.building?.name].join(' '));
      return (
        (!f.q || text.includes(normalize(f.q))) &&
        (!f.district || normalize(r.district || r.address).includes(normalize(f.district))) &&
        (!f.ward || r.ward === f.ward) &&
        (!f.kind || kind(r.design) === f.kind) &&
        (!f.min || effectiveRoomPrice(r) >= Number(f.min) * 1e6) &&
        (!f.max || effectiveRoomPrice(r) <= Number(f.max) * 1e6) &&
        (!f.area || (r.area !== null && r.area >= Number(f.area))) &&
        (!f.immediate || immediate(r.move_in_time)) &&
        (!f.favorites || fav.includes(r.id))
      );
    })
    .sort((a, b) =>
      f.sort === 'price_asc'
        ? effectiveRoomPrice(a) - effectiveRoomPrice(b)
        : f.sort === 'price_desc'
          ? effectiveRoomPrice(b) - effectiveRoomPrice(a)
          : f.sort === 'area_desc'
            ? (b.area ?? 0) - (a.area ?? 0)
            : 0
    );
}
