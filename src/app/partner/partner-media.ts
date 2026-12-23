import "server-only";

export type PartnerHome = { name: string; code: string; assigned: boolean; seller: { name: string; code: string } | null };
export type PartnerCover = { url: string; count: number };
export type PartnerMedia = { listed: boolean; images: string[]; video: string | null };
export type PartnerDetail = { ward: string | null; city: string | null; verifiedAt: string | null; description: string | null };
