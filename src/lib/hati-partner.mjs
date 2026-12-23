// HATI PARTNER — shared rules for the CTV portal (server pages, client filters, unit tests). No I/O here.

export const PARTNER_PAGE_SIZE = 25;
export const PARTNER_SORTS = /** @type {const} */ (['newest', 'price_asc', 'price_desc', 'area_desc']);
export const PARTNER_SORT_LABELS = {
  newest: 'Mới nhất', price_asc: 'Giá thấp → cao', price_desc: 'Giá cao → thấp', area_desc: 'Diện tích lớn nhất',
};
/** Signed media links live 10 minutes; pages refresh a little before that. */
export const PARTNER_MEDIA_TTL_SECONDS = 600;
export const PARTNER_REFRESH_MS = 8 * 60 * 1000;
/** What a CTV may know about commission (Tài chính CTV): set per deal by HATI, no fixed rate. */
export const PARTNER_COMMISSION_LONG =
  'Hoa hồng CTV không theo tỷ lệ cố định: HATI xác nhận số tiền cho từng giao dịch thành công mà bạn giới thiệu. ' +
  'Số dự kiến, đã duyệt và đã nhận nằm trong Tài chính CTV.';

const MAX_MONEY_MILLIONS = 1000000;
const one = (v) => (Array.isArray(v) ? v[0] : v);
const text = (params, key, max) => {
  const v = one(params?.[key]);
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
};
const numberText = (params, key) => {
  const v = text(params, key, 30);
  return v && /^\d+(\.\d+)?$/.test(v) && Number(v) <= MAX_MONEY_MILLIONS ? v : '';
};

/** Filters from the URL, clamped like the catalog RPC (invalid values are dropped, never sent). */
export function parsePartnerFilters(params) {
  const sort = text(params, 'sort', 30);
  const page = text(params, 'page', 12);
  const n = /^\d+$/.test(page) ? Number(page) : 1;
  const f = {
    q: text(params, 'q', 80), design: text(params, 'design', 100), district: text(params, 'district', 100),
    min: numberText(params, 'min'), max: numberText(params, 'max'), area: numberText(params, 'area'),
    sort: PARTNER_SORTS.includes(sort) ? sort : 'newest',
    immediate: one(params?.immediate) === '1', discountOnly: one(params?.discountOnly) === '1',
    view: one(params?.view) === 'list' ? 'list' : 'grid',
    page: Number.isSafeInteger(n) ? Math.max(1, Math.min(4001, n)) : 1,
  };
  if (f.min && f.max && Number(f.min) > Number(f.max)) { f.min = ''; f.max = ''; }
  return f;
}

/** Arguments of livo_partner_v4_catalog for these filters (prices are entered in millions of đồng). */
export function partnerCatalogArgs(f) {
  return {
    p_query: f.q, p_design: f.design, p_district: f.district,
    p_min: f.min ? Number(f.min) * 1e6 : null, p_max: f.max ? Number(f.max) * 1e6 : null,
    p_area: f.area ? Number(f.area) : null, p_immediate: f.immediate, p_sort: f.sort,
    p_offset: (f.page - 1) * PARTNER_PAGE_SIZE, p_discount_only: f.discountOnly,
  };
}

/** Query string for /partner; defaults are left out so links stay short. `patch` overrides (page resets unless set). */
export function partnerQuery(f, patch = {}) {
  const next = { ...f, page: 1, ...patch };
  const params = new URLSearchParams();
  for (const key of ['q', 'district', 'design', 'min', 'max', 'area']) if (next[key]) params.set(key, String(next[key]));
  if (next.sort && next.sort !== 'newest') params.set('sort', next.sort);
  if (next.immediate) params.set('immediate', '1');
  if (next.discountOnly) params.set('discountOnly', '1');
  if (next.view === 'list') params.set('view', 'list');
  if (next.page > 1) params.set('page', String(next.page));
  const s = params.toString();
  return s ? '/partner?' + s : '/partner';
}

/** Filters in the sheet that are set (search and district chips are visible on their own). */
export function activePartnerFilters(f) {
  return [f.design, f.min || f.max, f.area, f.immediate, f.discountOnly, f.sort !== 'newest'].filter(Boolean).length;
}

export function partnerPrices(room) {
  const base = Number(room?.price);
  const sale = Number(room?.discount_price);
  const discounted = Number.isFinite(base) && base > 0 && Number.isFinite(sale) && sale > 0 && sale < base;
  const effective = discounted ? sale : base;
  return {
    base, effective, discounted, saving: discounted ? base - sale : 0,
    percent: discounted ? Math.round((1 - sale / base) * 100) : 0,
  };
}

export function vnd(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString('vi-VN') + ' đ' : '—';
}

/** Short price for cards: 6.500.000 → "6,5 triệu". */
export function millions(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 'Liên hệ';
  return (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' triệu';
}

const clean = (v) => (typeof v === 'string' ? v.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim() : '');

/** Text a CTV sends to a customer: public fields only (no links, no internal or owner data, no commission). */
export function partnerShareText(room) {
  const p = partnerPrices(room);
  const area = room?.area != null && Number.isFinite(Number(room.area)) ? Number(room.area) + ' m²' : '';
  return [
    'HATI LIVING — PHÒNG ĐANG TRỐNG',
    clean(room?.room_name),
    clean(room?.room_code) && 'Mã phòng: ' + clean(room.room_code),
    Number.isFinite(p.effective) && p.effective > 0 && 'Giá thuê: ' + vnd(p.effective) + '/tháng',
    p.discounted && 'Giá niêm yết: ' + vnd(p.base) + ' (giảm ' + vnd(p.saving) + ')',
    (clean(room?.ward) || clean(room?.district)) && 'Khu vực: ' + [clean(room?.ward), clean(room?.district)].filter(Boolean).join(', '),
    area && 'Diện tích: ' + area,
    clean(room?.design) && 'Thiết kế: ' + clean(room.design),
    clean(room?.move_in_time) && 'Vào ở: ' + clean(room.move_in_time),
  ].filter(Boolean).join('\n');
}

/** A Storage object path as hati_partner returns it (no "." / ".." segments, no URL). */
export function isPartnerObjectPath(p) {
  return typeof p === 'string' && p.length <= 300 && /^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/.test(p) &&
    !p.split('/').some((s) => s === '.' || s === '..');
}

export const ROOM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
