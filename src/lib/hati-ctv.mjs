// HATI "CTV của tôi" — pure helpers shared by the Staff Center tab and the Admin proposal queue (public.hati_ctv).
import { accountError } from './hati-account.mjs';

const MESSAGES = Object.freeze({
  denied: 'Bạn không có quyền xem mục này. Chỉ nhân viên kinh doanh đang hoạt động mới có danh sách CTV.',
  email_taken: 'Email này đã có tài khoản hoặc thuộc một nhân sự. Hãy dùng email khác.',
  already_proposed: 'Email này đã được đề xuất và đang chờ Admin xử lý.',
  too_many: 'Bạn đang có 10 đề xuất chờ duyệt. Hãy chờ Admin xử lý trước khi đề xuất thêm.',
  no_account: 'Chưa có tài khoản CTV với email này. Hãy tạo tài khoản trước rồi xác nhận.',
  invalid_name: 'Họ tên CTV cần từ 1 đến 100 ký tự.',
  invalid_phone: 'Số điện thoại không hợp lệ.',
});

/** Vietnamese message for an error of public.hati_ctv. */
export function ctvError(error) {
  const code = typeof error === 'string' ? error : typeof error?.message === 'string' ? error.message : '';
  if (Object.prototype.hasOwnProperty.call(MESSAGES, code)) return MESSAGES[code];
  return accountError(error);
}

export const CTV_STATUS = Object.freeze({
  active: { label: 'Hoạt động', tone: 'ok' },
  new: { label: 'Chưa đăng nhập', tone: 'wait' },
  locked: { label: 'Đã khóa', tone: 'off' },
});

export const PROPOSAL_STATUS = Object.freeze({
  pending: 'Chờ Admin duyệt',
  approved: 'Đã cấp tài khoản',
  rejected: 'Không duyệt',
  withdrawn: 'Đã rút',
});

export const DELIVERY = Object.freeze({
  sent: 'Đã gửi Telegram', pending: 'Chờ gửi Telegram', sending: 'Đang gửi Telegram',
  uncertain: 'Telegram chưa xác định', failed: 'Gửi Telegram lỗi',
});

/** Showing state at a given time: cancelled, upcoming (starts later) or done (start time has passed). */
export function visitState(v, nowMs) {
  if (v.cancelled) return { key: 'cancelled', label: 'Đã hủy' };
  return Date.parse(v.starts) > nowMs ? { key: 'upcoming', label: 'Sắp dẫn' } : { key: 'done', label: 'Đã dẫn' };
}

/** Header tiles: number of CTVs, usable (not locked) ones, showings this month (not cancelled). */
export function ctvSummary(partners) {
  const list = Array.isArray(partners) ? partners : [];
  return {
    total: list.length,
    active: list.filter(p => p.status !== 'locked').length,
    month: list.reduce((n, p) => n + (Number(p.month) || 0), 0),
  };
}

/** Case- and accent-insensitive match on name and code. */
export function matchCtv(p, query) {
  const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const q = fold(query).trim();
  return !q || fold(p.name).includes(q) || fold(p.code).includes(q);
}

/** Proposal form → payload for hati_ctv('propose'); returns { error } when a required field is missing. */
export function proposalPayload(form) {
  const full_name = String(form.full_name ?? '').replace(/\s+/g, ' ').trim();
  const email = String(form.email ?? '').trim().toLowerCase();
  const phone = String(form.phone ?? '').trim();
  const note = String(form.note ?? '').trim();
  if (!full_name || !email) return { error: 'Nhập họ tên và email đăng nhập của CTV.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Email không hợp lệ.' };
  if (note.length > 500) return { error: 'Ghi chú tối đa 500 ký tự.' };
  return { data: { full_name, email, ...(phone ? { phone } : {}), ...(note ? { note } : {}) } };
}
