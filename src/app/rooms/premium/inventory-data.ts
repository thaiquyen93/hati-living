import { apiFetch, type AuthActor } from "@/lib/api-client";
import { effectiveRoomPrice } from "../../../components/hati-room/similar-room-ranking";
import type { RoomBuilding } from "@/lib/hati-property.mjs";

export type Room = {
  id: string;
  room_code?: string | null;
  room_name: string;
  address: string | null;
  real_address?: string | null;
  district: string | null;
  ward: string | null;
  street: string | null;
  price: number;
  discount_price?: number | string | null;
  area: number | null;
  design: string | null;
  images: string[] | null;
  approval_status: string | null;
  status: string | null;
  created_at: string;
  last_verified_at: string | null;
  created_by: string | null;
};
export type Commission = { room_id: string; commission_type: string | null; commission_value: number | null };
export type Inventory = { rooms: Room[]; commissions: Record<string, Commission>; names: Record<string, string>; warnings: string[]; role: "admin" | "manager" };
const ecoMoneyFormatter = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0, style: "currency", currency: "VND" });
export const money = (n: number) => ecoMoneyFormatter.format(n);
export const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim();
export function designLabel(s: string | null) {
  const k = norm(s || "").replace(/[_-]/g, " ");
  if (k === "studio") return "Studio";
  if (["duplex", "loft", "gac", "co gac", "mezzanine", "gac lung"].includes(k)) return "Có gác";
  if (/^1pn(?:\b|$)|^1 phong ngu/.test(k)) return "1PN";
  if (/^2pn(?:\b|$)|^2 phong ngu/.test(k)) return "2PN";
  return s || "Chưa cập nhật";
}
export function commissionText(c: Commission | undefined) {
  if (!c) return "Chưa cập nhật";
  if (c.commission_type === "negotiable") return "Thỏa thuận";
  if (c.commission_value == null || !Number.isFinite(Number(c.commission_value))) return "Chưa cập nhật";
  const v = Number(c.commission_value);
  switch (c.commission_type) {
    case "percentage": return `${v.toLocaleString("vi-VN")}% tiền thuê`;
    case "fixed": return money(v);
    case "months": return `${v.toLocaleString("vi-VN")} tháng tiền thuê`;
    default: return "Chưa cập nhật";
  }
}
const ecoDateFormatter = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
export function freshness(s: string | null) {
  const t = s ? Date.parse(s) : NaN;
  if (!Number.isFinite(t)) return "Chưa xác minh";
  return ecoDateFormatter.format(new Date(t));
}

export type InventorySnapshot = Pick<Inventory, "rooms" | "role"> & {
  buildings?: ReadonlyMap<string, RoomBuilding>;
  commissionsByRoom?: Record<string, Commission>;
};
export type InventoryDetails = Omit<Inventory, "rooms" | "role">;

type ApiRoom = {
  id: string;
  room_code?: string | null;
  room_name: string;
  city?: string | null;
  district?: string | null;
  ward?: string | null;
  street?: string | null;
  real_address?: string | null;
  building_id?: string | null;
  building_code?: string | null;
  building_name?: string | null;
  floor?: number | null;
  unit_label?: string | null;
  price: number;
  discount_price?: number | null;
  area?: number | null;
  design?: string | null;
  images?: string[] | null;
  approval_status?: string | null;
  status?: string | null;
  created_at: string;
  last_verified_at?: string | null;
  created_by?: string | null;
  private_details?: {
    commission_type?: string | null;
    commission_value?: number | null;
  } | null;
};

export async function loadInventorySnapshot(alive: () => boolean = () => true): Promise<InventorySnapshot> {
  const ensureActive = () => { if (!alive()) throw Error("Đã dừng tải kho phòng."); };
  ensureActive();
  const actor = await apiFetch<AuthActor>("/api/v1/auth/me");
  ensureActive();
  if (!actor || actor.role !== "admin") throw new Error("Kho phòng quản trị chỉ dành cho Admin.");

  const raw = await apiFetch<ApiRoom[]>("/api/v1/rooms");
  ensureActive();
  const rows = Array.isArray(raw) ? raw : [];
  const buildings = new Map<string, RoomBuilding>();
  const commissionsByRoom: Record<string, Commission> = Object.create(null);

  const mapped: Room[] = rows.map(r => {
    if (r.building_id && r.building_name) {
      buildings.set(r.id, {
        id: r.building_id,
        name: r.building_name,
        code: r.building_code ?? null,
        floor: r.floor ?? null,
        unit: r.unit_label ?? null,
      });
    }
    if (r.private_details) {
      commissionsByRoom[r.id] = {
        room_id: r.id,
        commission_type: r.private_details.commission_type ?? null,
        commission_value: r.private_details.commission_value == null ? null : Number(r.private_details.commission_value),
      };
    }
    return {
      id: r.id,
      room_code: r.room_code ?? null,
      room_name: r.room_name,
      address: [r.street, r.ward, r.district, r.city].filter(Boolean).join(", ") || r.building_name || null,
      real_address: r.real_address ?? null,
      district: r.district ?? null,
      ward: r.ward ?? null,
      street: r.street ?? null,
      price: Number(r.price),
      discount_price: r.discount_price == null ? null : Number(r.discount_price),
      area: r.area == null ? null : Number(r.area),
      design: r.design ?? null,
      images: r.images ?? [],
      approval_status: r.approval_status ?? null,
      status: r.status ?? null,
      created_at: r.created_at,
      last_verified_at: r.last_verified_at ?? null,
      created_by: r.created_by ?? null,
    };
  });

  return { rooms: mapped, role: "admin", buildings, commissionsByRoom };
}

export async function loadInventoryDetails(
  rooms: readonly Room[],
  alive: () => boolean = () => true,
  includeNames = true,
  snapshotCommissions?: Record<string, Commission>,
): Promise<InventoryDetails> {
  const ensureActive = () => { if (!alive()) throw Error("Đã dừng tải kho phòng."); };
  ensureActive();
  const commissions: Record<string, Commission> = Object.create(null);
  const names: Record<string, string> = Object.create(null);
  const warnings: string[] = [];

  for (const r of rooms) {
    if (snapshotCommissions?.[r.id]) {
      commissions[r.id] = snapshotCommissions[r.id];
    }
  }

  if (includeNames) {
    try {
      const users = await apiFetch<Array<{ id: string; full_name?: string; fullName?: string }>>("/api/v1/users");
      ensureActive();
      if (Array.isArray(users)) {
        for (const u of users) names[u.id] = u.full_name || u.fullName || "Chưa cập nhật";
      }
    } catch {
      warnings.push("Không thể đọc tên người đăng.");
    }
  }

  return { commissions, names, warnings };
}

export async function loadInventory(alive: () => boolean = () => true): Promise<Inventory> {
  const snapshot = await loadInventorySnapshot(alive);
  return { ...snapshot, ...await loadInventoryDetails(snapshot.rooms, alive, true, snapshot.commissionsByRoom) };
}

export type InventoryFilters = {
  approval: string; status: string; district: string; ward: string;
  design: string; sort: string; min: string; max: string;
};

function inventoryEntry(room: Room, building?: string) {
  return {
    text: norm([room.id, room.room_code, room.room_name, room.address, room.district, room.ward, room.street, building].join(" ")),
    street: norm(room.street || room.address || ""),
    district: room.district === null ? null : norm(room.district),
    ward: room.ward === null ? null : norm(room.ward),
    design: designLabel(room.design),
  };
}

export type InventorySearchIndex = ReadonlyMap<Room, ReturnType<typeof inventoryEntry>>;

export function createInventorySearchIndex(rooms: readonly Room[], buildings?: ReadonlyMap<string, { name: string; code?: string | null; unit?: string | null }>): InventorySearchIndex {
  return new Map(rooms.map(room => { const b = buildings?.get(room.id); return [room, inventoryEntry(room, b ? [b.name, b.code, b.code?.replace(/-/g, ""), b.unit].filter(Boolean).join(" ") : undefined)]; }));
}

export function validInventoryRange(min: string, max: string, scale = 1) {
  return [min, max].every(v => v === "" || (v.trim() !== "" && Number.isFinite(Number(v) * scale) && Number(v) >= 0)) &&
    (!min || !max || Number(min) <= Number(max));
}

export function validPrices(f: InventoryFilters) {
  return validInventoryRange(f.min, f.max, 1e6);
}

export function inventoryStreetMatches(room: Room, needle: string, index: InventorySearchIndex) {
  return !needle || (index.get(room) ?? inventoryEntry(room)).street.includes(needle);
}

function inventoryPredicate(q: string, f: InventoryFilters, index: InventorySearchIndex): (room: Room) => boolean {
  if (!validPrices(f)) return () => false;
  const terms = norm(q).split(/\s+/).filter(Boolean);
  const district = norm(f.district), ward = norm(f.ward);
  const min = f.min ? Number(f.min) * 1e6 : null, max = f.max ? Number(f.max) * 1e6 : null;
  return room => {
    if ((f.approval !== "all" && room.approval_status !== f.approval) ||
      (f.status !== "all" && room.status !== f.status) ||
      (min !== null && !(effectiveRoomPrice(room) >= min)) ||
      (max !== null && !(effectiveRoomPrice(room) <= max))) return false;
    const entry = index.get(room) ?? inventoryEntry(room);
    return (f.district === "all" || entry.district === district) &&
      (f.ward === "all" || entry.ward === ward) &&
      (f.design === "all" || entry.design === f.design) &&
      terms.every(term => entry.text.includes(term));
  };
}

export function filterInventory(rooms: readonly Room[], q: string, f: InventoryFilters, index = createInventorySearchIndex(rooms)): Room[] {
  const result = rooms.filter(inventoryPredicate(q, f, index));
  if (f.sort === "price_asc") result.sort((a, b) => effectiveRoomPrice(a) - effectiveRoomPrice(b));
  if (f.sort === "price_desc") result.sort((a, b) => effectiveRoomPrice(b) - effectiveRoomPrice(a));
  if (f.sort === "area_desc") result.sort((a, b) => (b.area ?? -1) - (a.area ?? -1));
  return result;
}

export function countInventory(rooms: readonly Room[], q: string, f: InventoryFilters, index = createInventorySearchIndex(rooms)) {
  const matches = inventoryPredicate(q, f, index);
  let count = 0;
  for (const room of rooms) if (matches(room)) count++;
  return count;
}

export function summarizeInventory(rooms: readonly Room[]) {
  let pending = 0, available = 0, rented = 0;
  for (const room of rooms) {
    if (room.approval_status === "pending") pending++;
    if (room.approval_status === "approved" && room.status === "available") available++;
    if (room.status === "rented") rented++;
  }
  return { total: rooms.length, pending, available, rented };
}
