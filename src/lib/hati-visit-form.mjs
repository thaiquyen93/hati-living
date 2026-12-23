/** Client-side checks for the Báo dẫn khách form. Same rules as public.hati_v3 (op create/edit), so a Saler or CTV
 * sees what to fix before the RPC answers a bare 'invalid'. The database still enforces them. */
/** Like hati_v3: drop spaces . ( ) -, 00 -> +, +84 -> 0. Vietnam: 0xxxxxxxxx; abroad: +<country><number> (7-15 digits). */
export const normalPhone = (raw) => String(raw ?? '').replace(/[ .()-]/g, '').replace(/^00/, '+').replace(/^\+84/, '0');
export const validPhone = (raw) => /^(0[0-9]{9}|\+[1-9][0-9]{6,14})$/.test(normalPhone(raw));
/** starts: value of <input type="datetime-local"> read as Vietnam time (UTC+7). Returns '' when valid, else a message. */
export function checkVisit(starts, customer, phone, now = Date.now()) {
  const t = Date.parse(String(starts ?? '') + ':00+07:00');
  if (!Number.isFinite(t) || Math.floor(t / 60000) * 60000 <= now) return 'Chọn thời gian dẫn ở tương lai (giờ Việt Nam).';
  const name = String(customer ?? '').trim();
  if (!name || name.length > 120) return 'Nhập tên khách hàng (bắt buộc, tối đa 120 ký tự).';
  if (!String(phone ?? '').trim()) return 'Nhập số điện thoại khách hàng (bắt buộc).';
  if (!validPhone(phone)) return 'Số điện thoại chưa hợp lệ. Khách Việt Nam: 10 số bắt đầu bằng 0 (hoặc +84). Khách nước ngoài: + mã quốc gia và số, ví dụ +44 7911 123456.';
  return '';
}

/** Short reference shown to people for a visit (Báo dẫn): LD- + first 8 hex digits of its id. The full id stays in the DB notice. */
export function visitCode(id) {
  const s = typeof id === 'string' ? id.replace(/[^0-9a-f]/gi, '') : '';
  return s.length >= 8 ? 'LD-' + s.slice(0, 8).toUpperCase() : '';
}
