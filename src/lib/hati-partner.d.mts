export type PartnerSort = 'newest' | 'price_asc' | 'price_desc' | 'area_desc';
export type PartnerFilters = {
  q: string; design: string; district: string; min: string; max: string; area: string; sort: PartnerSort;
  immediate: boolean; discountOnly: boolean; view: 'grid' | 'list'; page: number;
};
export type PartnerPriced = { price: number | string; discount_price?: number | string | null };
export type PartnerShareRoom = PartnerPriced & {
  room_name: string; room_code?: string | null; district?: string | null; area?: number | string | null;
  design?: string | null; move_in_time?: string | null; ward?: string | null;
};
export const PARTNER_PAGE_SIZE: number;
export const PARTNER_SORTS: readonly PartnerSort[];
export const PARTNER_SORT_LABELS: Readonly<Record<PartnerSort, string>>;
export const PARTNER_MEDIA_TTL_SECONDS: number;
export const PARTNER_REFRESH_MS: number;
export const PARTNER_COMMISSION_LONG: string;
export function parsePartnerFilters(params: Record<string, string | string[] | undefined> | null | undefined): PartnerFilters;
export function partnerCatalogArgs(f: PartnerFilters): {
  p_query: string; p_design: string; p_district: string; p_min: number | null; p_max: number | null; p_area: number | null;
  p_immediate: boolean; p_sort: PartnerSort; p_offset: number; p_discount_only: boolean;
};
export function partnerQuery(f: PartnerFilters, patch?: Partial<PartnerFilters>): string;
export function activePartnerFilters(f: PartnerFilters): number;
export function partnerPrices(room: PartnerPriced): { base: number; effective: number; discounted: boolean; saving: number; percent: number };
export function vnd(value: unknown): string;
export function millions(value: unknown): string;
export function partnerShareText(room: PartnerShareRoom): string;
export function isPartnerObjectPath(p: unknown): p is string;
export const ROOM_ID: RegExp;
