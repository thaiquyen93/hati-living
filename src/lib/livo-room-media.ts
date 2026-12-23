type RoomMedia = { images: string[] | null; video_url: string | null };
export const MEDIA_PILOT_ENABLED = false;
const RELATIVE_ORIGINS = /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/;

export function roomMediaObjectPath(value: string, baseUrl: string): string | null {
  try {
    if (
      RELATIVE_ORIGINS.test(new URL(baseUrl).origin) &&
      value.trim() === value &&
      /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(value)
    ) {
      const parts = value.split("/");
      if (parts.some(s => s === "." || s === "..")) return null;
      return value;
    }
  } catch { return null; }
  return null;
}

export function isRoomMediaRef(value: unknown, baseUrl = "http://127.0.0.1:3000"): value is string {
  if (typeof value !== "string") return false;
  if (value.startsWith("/api/v1/media/")) return true;
  if (/^https?:\/\//i.test(value)) return true;
  return roomMediaObjectPath(value, baseUrl) !== null;
}

export function roomImageRefs(images: readonly unknown[] | null | undefined, baseUrl?: string): string[] {
  return Array.from(new Set((images ?? []).filter((value): value is string => isRoomMediaRef(value, baseUrl))));
}

export function signedRoomMediaUrl(value: unknown): value is string {
  return typeof value === "string" && (value.startsWith("/api/v1/media/") || /^https?:\/\//i.test(value));
}

export async function resolveRoomMedia(
  _client: unknown, media: RoomMedia,
): Promise<{ media: RoomMedia; unavailable: number }> {
  return { media, unavailable: 0 };
}
