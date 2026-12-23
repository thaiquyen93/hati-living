export const NETWORK_MESSAGE: string;
export function propertyError(error: unknown): string;
export function fold(text: unknown): string;
export function matchesQuery(text: unknown, query: unknown): boolean;
export type BuildingFields = {
  name: string; city: string; district: string; ward: string; street: string; real_address: string;
  owner_name: string; owner_phone: string; owner_zalo: string; public_note: string; private_note: string;
};
export function buildingPayload(form: Partial<Record<keyof BuildingFields, unknown>> | null | undefined): BuildingFields;
export type BuildingTag = { room: string; building: string; name: string; code?: string; floor?: number | null; unit?: string | null; archived?: boolean };
export type RoomBuilding = { id: string; name: string; code: string | null; floor: number | null; unit: string | null };
export function buildingTags(tags: unknown): Map<string, RoomBuilding>;
export function unitLabel(code: unknown, unit: unknown): string;
export function normalizeCode(value: unknown): string;
export function suggestCode(name: unknown): string;
export function newRequestId(c?: { randomUUID?: () => string; getRandomValues: <T extends Uint8Array>(a: T) => T }): string;
export const ROOM_STATUS: Readonly<Record<string, string>>;
export const APPROVAL: Readonly<Record<string, string>>;
