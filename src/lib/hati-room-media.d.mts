export type MediaKind = "images" | "video";
export type Cell = { x: number; y: number; w: number; h: number };

export const MAX_ROOM_IMAGES: 10;
export const MAX_MEDIA_BYTES: number;
export const MEDIA_TYPES: Record<MediaKind, Record<string, string>>;
export const MEDIA_OFFLINE: string;
export function mediaAccept(kind: MediaKind): string;
export function fileProblem(file: { type: string; size: number }, kind: MediaKind): string;
export function newMediaPath(roomId: string, kind: MediaKind, type: string, random?: Pick<Crypto, "getRandomValues">): string;
export function sameList(a: readonly string[], b: readonly string[]): boolean;
export function moveItem<T>(list: readonly T[], from: number, to: number): T[];
export function toCover(list: readonly string[], ref: string): string[];
export function replaceRef(list: readonly string[], ref: string, next: string): string[];
export function withoutRefs(list: readonly string[], refs: readonly string[]): string[];
export function mediaError(error: unknown, status?: number): string;
export function shiftedCell(i: number, from: number, to: number): number;
export function nearestCell(cells: readonly Cell[], x: number, y: number): number;
