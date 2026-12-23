import { apiFetch, type AuthActor } from "@/lib/api-client";
import { roomImageRefs } from "@/lib/livo-room-media";

export type StaffRole = "admin" | "manager" | "saler" | "staff";
export type RoomKind = "studio" | "loft" | "1pn" | "2pn" | "other";
export type LiveRoom = {
  id: string; room_code?: string | null; title: string; kind: RoomKind; design: string;
  district: string; ward: string; street: string; address: string; area: number | null; price: number; discount_price?: number | string | null;
  status: "Vào ở ngay" | "Đang trống"; images: string[]; description?: string | null;
};

type ApiRoomRow = {
  id: string;
  room_code?: string | null;
  room_name: string;
  city?: string | null;
  district?: string | null;
  ward?: string | null;
  street?: string | null;
  building_name?: string | null;
  area?: number | null;
  price: number;
  discount_price?: number | string | null;
  design?: string | null;
  move_in_time?: string | null;
  description?: string | null;
  images?: string[] | null;
};

export function normalizeDesign(value: string | null): RoomKind {
  const key = (value ?? "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim().replace(/\s+/g, "_");
  if (key === "studio") return "studio";
  if (["duplex", "loft", "gac", "co_gac", "mezzanine", "gac_lung"].includes(key)) return "loft";
  if (["1pn", "one_bedroom", "1_phong_ngu", "1pn_1wc"].includes(key)) return "1pn";
  if (["2pn", "two_bedroom", "2_phong_ngu", "2pn_1wc", "2pn_2wc"].includes(key)) return "2pn";
  return "other";
}

function mapRoom(row: ApiRoomRow): LiveRoom {
  const moveIn = (row.move_in_time ?? "").trim().toLocaleLowerCase("vi");
  const address = [row.street, row.ward, row.district, row.city].filter(Boolean).join(", ") || row.building_name || "Chưa cập nhật địa chỉ";
  return {
    id: row.id,
    room_code: row.room_code ?? null,
    title: row.room_name,
    kind: normalizeDesign(row.design ?? null),
    design: row.design ?? "",
    district: row.district?.trim() ?? "",
    ward: row.ward?.trim() ?? "",
    street: row.street?.trim() ?? "",
    address,
    area: row.area == null ? null : Number(row.area),
    price: Number(row.price),
    discount_price: row.discount_price == null ? null : Number(row.discount_price),
    status: ["ở ngay", "vào ở ngay"].includes(moveIn) ? "Vào ở ngay" : "Đang trống",
    images: roomImageRefs(row.images),
    description: row.description ?? null,
  };
}

export async function loadLiveRooms(): Promise<{ role: StaffRole; rooms: LiveRoom[] }> {
  const actor = await apiFetch<AuthActor>("/api/v1/auth/me");
  if (!actor || (actor.role !== "admin" && actor.role !== "saler")) {
    throw new Error("Không thể xác minh quyền tài khoản. Vui lòng đăng nhập bằng tài khoản Admin hoặc Saler đang hoạt động.");
  }
  const rows = await apiFetch<ApiRoomRow[]>("/api/v1/rooms?status=available&approval=approved");
  return { role: actor.role as StaffRole, rooms: (Array.isArray(rows) ? rows : []).map(mapRoom) };
}
