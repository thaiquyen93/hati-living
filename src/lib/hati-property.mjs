// SMART PROPERTY (public.hati_property) helpers shared by the building pages, the posting form and room search.
// No imports: also loaded by node:test.

// Short error codes raised by public.hati_property → text for the user.
const MESSAGES = Object.freeze({
  denied: 'Tài khoản không có quyền thực hiện thao tác này.',
  invalid: 'Dữ liệu không hợp lệ. Kiểm tra lại các ô đã nhập.',
  too_long: 'Có nội dung quá dài. Rút gọn rồi thử lại.',
  invalid_phone: 'Số điện thoại không hợp lệ: 10–11 số, bắt đầu bằng 0 hoặc +84.',
  missing_name: 'Nhập tên tòa nhà (ít nhất 2 ký tự).',
  missing_location: 'Chọn đủ khu vực, phường/xã và tên đường.',
  missing_address: 'Nhập địa chỉ thực tế của tòa nhà (số nhà, hẻm, đường).',
  not_found: 'Không tìm thấy tòa nhà hoặc phòng (có thể đã được lưu trữ hoặc đã xóa).',
  archived: 'Tòa nhà đã được lưu trữ. Khôi phục trước khi thay đổi.',
  stale: 'Dữ liệu vừa được người khác cập nhật. Tải lại để xem bản mới nhất rồi thử lại.',
  conflict: 'Có phòng đã thuộc tòa nhà khác, hoặc yêu cầu này đã được tài khoản khác dùng. Tải lại rồi thử lại.',
  room_not_found: 'Phòng không tồn tại hoặc đã bị xóa.',
  missing_owner_phone: 'Tòa nhà chưa có số chủ nhà: nhập số điện thoại chủ nhà cho phòng này.',
  invalid_op: 'Thao tác không được hỗ trợ.',
  invalid_code: 'Mã tòa nhà gồm 2–12 chữ cái không dấu hoặc số, có thể có dấu gạch ngang (ví dụ: HDV, LH-2).',
});

export const NETWORK_MESSAGE = 'Mất kết nối. Tải lại để kiểm tra kết quả trước khi thử lại.';
const GENERIC = 'Không thể hoàn tất. Kiểm tra thông tin, quyền và trạng thái mới nhất rồi thử lại.';

/** User-facing text for an RPC error (or a bare message). */
export function propertyError(error) {
  if (!error) return '';
  const message = typeof error === 'string' ? error : typeof error.message === 'string' ? error.message : '';
  if (Object.prototype.hasOwnProperty.call(MESSAGES, message)) return MESSAGES[message];
  // public.submit_room (op 'post') raises its own Vietnamese messages, e.g. 'Giá thuê không hợp lệ'.
  if (/[À-ỹ]/.test(message) && message.length <= 300 && !/[<>]/.test(message)) return message;
  return GENERIC;
}

// Same folding as hati_property.fold() in the database: lowercase, no Vietnamese diacritics, other runs → one space.
const FROM = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';
const TO = 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd';

export function fold(text) {
  if (text === null || text === undefined) return '';
  let out = '';
  for (const ch of String(text).normalize('NFC').toLowerCase()) {
    const i = FROM.indexOf(ch);
    out += i >= 0 ? TO[i] : ch;
  }
  return out.replace(/[^a-z0-9/]+/g, ' ').trim();
}

/** Every word of the query appears in the text (both folded), like the database search. */
export function matchesQuery(text, query) {
  const words = fold(query).split(' ').filter(Boolean);
  if (!words.length) return true;
  const haystack = fold(text);
  return words.every(word => haystack.includes(word));
}

const BUILDING_FIELDS = Object.freeze(['name', 'city', 'district', 'ward', 'street', 'real_address',
  'owner_name', 'owner_phone', 'owner_zalo', 'public_note', 'private_note']);

/** The editable fields of a building as the database expects them (strings; blank = empty). */
export function buildingPayload(form) {
  const out = {};
  for (const key of BUILDING_FIELDS) out[key] = typeof form?.[key] === 'string' ? form[key] : '';
  return out;
}

/** room id → {id, name, code, floor, unit} of its building, from op 'tags' (v1 or hati_property2). Archived buildings are skipped. */
export function buildingTags(tags) {
  const map = new Map();
  if (!Array.isArray(tags)) return map;
  for (const tag of tags) {
    if (tag && typeof tag.room === 'string' && typeof tag.building === 'string' && typeof tag.name === 'string' && !tag.archived) {
      map.set(tag.room, { id: tag.building, name: tag.name, code: typeof tag.code === 'string' ? tag.code : null,
        floor: Number.isInteger(tag.floor) ? tag.floor : null, unit: typeof tag.unit === 'string' ? tag.unit : null });
    }
  }
  return map;
}

/** Code of a room inside its building: "HDV · P101" (building code + unit), or the building code alone. */
export function unitLabel(code, unit) {
  const c = typeof code === 'string' ? code.trim() : '';
  const u = typeof unit === 'string' ? unit.trim() : '';
  return c && u ? `${c} · ${u}` : c || u;
}

const CODE_STOP = new Set(['toa', 'nha', 'chung', 'cu', 'mini', 'can', 'ho', 'so', 'ngo', 'ngach', 'hem', 'duong', 'pho', 'phuong', 'quan']);
/** Same base as hati_property.code_suggest (initials of the name's words); the database adds 2, 3… if taken. */
export function suggestCode(name) {
  const words = fold(name).split(' ').filter(w => w && !CODE_STOP.has(w)).slice(0, 4);
  let base = words.map(w => w[0]).join('').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (base.length < 2) base = fold(name).replace(/[^a-z0-9]/g, '').slice(0, 3).toUpperCase();
  return base.length >= 2 ? base : '';
}

/** Client copy of hati_property.code_norm: upper-case ASCII letters/digits with single dashes, 2–12 chars, or ''. */
export function normalizeCode(value) {
  if (typeof value !== 'string') return '';
  let t = '';
  for (const ch of value.normalize('NFC').toLowerCase().trim().replace(/ {2,}/g, ' ')) { const i = FROM.indexOf(ch); t += i >= 0 ? TO[i] : ch; }
  t = t.toUpperCase().replace(/[\s_]+/g, '-');
  return /^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(t) && t.length >= 2 && t.length <= 12 ? t : '';
}

/** A v4 UUID for request_id (idempotent create / post). Falls back to getRandomValues on older browsers. */
export function newRequestId(c = globalThis.crypto) {
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const ROOM_STATUS = Object.freeze({ available: 'Còn trống', reserved: 'Giữ chỗ', rented: 'Đã thuê', maintenance: 'Bảo trì' });
export const APPROVAL = Object.freeze({ pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối' });
