import type { Room } from "./inventory-data";

type AuditRoom = Pick<Room, "id" | "room_name" | "district" | "ward" | "address" | "last_verified_at">;
export type ReviewFilters = {
  duplicate: boolean;
  unverified: boolean;
  before: string;
};

export const noReviewFilters: ReviewFilters = { duplicate: false, unverified: false, before: "" };

// Preserve accents and address punctuation (e.g. 12/3 and 123 denote different buildings).
function keyPart(value: string | null) {
  return value?.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ") ?? "";
}

// Analyze the authorized snapshot before applying search and paging. A hidden or
// off-page match still warrants review. No decision or mutation follows a match.
export function indexRooms(rooms: readonly AuditRoom[]) {
  const first = new Map<string, string>();
  const duplicate = new Set<string>();
  const verified = new Map<string, number>();
  for (const room of rooms) {
    const date = room.last_verified_at && Date.parse(room.last_verified_at);
    if (typeof date === "number" && Number.isFinite(date)) verified.set(room.id, date);

    const parts = [room.district, room.ward, room.address, room.room_name].map(keyPart);
    if (!parts[2] || !parts[3]) continue;
    const key = JSON.stringify(parts);
    const other = first.get(key);
    if (other === undefined) first.set(key, room.id);
    else if (other !== room.id) {
      duplicate.add(other);
      duplicate.add(room.id);
    }
  }
  return { duplicate, verified };
}

export function reviewPredicate(index: ReturnType<typeof indexRooms>, filters: ReviewFilters) {
  // Vietnam business date, exclusive. An absent verification is not an old one.
  const cutoff = Date.parse(filters.before + "T00:00:00+07:00");
  return ({ id }: Pick<Room, "id">) => {
    if (filters.duplicate && !index.duplicate.has(id)) return false;
    const verifiedAt = index.verified.get(id);
    if (filters.unverified) return verifiedAt === undefined;
    return !filters.before || (verifiedAt !== undefined && verifiedAt < cutoff);
  };
}
